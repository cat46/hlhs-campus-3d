import * as THREE from 'three';

const TOP = 60;
/** 天氣共用參數：地面濕度、天光、以及由上往下看的遮蔽圖 */
export const wetness = {
  wet: { value: 0 }, skyLow: { value: new THREE.Color() }, cover: { value: null as THREE.Texture | null },
  /** x、z 中心與半徑 */
  area: { value: new THREE.Vector3(0, 0, 1) },
};

const SHELTER = /* glsl */ `
uniform sampler2D cover; uniform vec3 area;
// 這個位置正上方最高物體的高度；範圍外視為露天
float roofAt(vec2 xz) {
  vec2 uv = vec2(xz.x - area.x, area.y - xz.y) / area.z * .5 + .5;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return -9.;
  return ${TOP}. - texture2D(cover, uv).r * ${TOP + 5}.;
}`;

/** 讓地坪材質下雨時變深、映出天光；屋簷與走廊下保持乾燥 */
export function rainable<T extends THREE.MeshStandardMaterial>(material: T): T {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wetness);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRain;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 rw = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          rw = instanceMatrix * rw;
        #endif
        vRain = (modelMatrix * rw).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRain; uniform float wet; uniform vec3 skyLow; ${SHELTER}
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float smoothNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + 1.), f.x), f.y); }`)
      .replace('#include <opaque_fragment>', `
        if (wet > 0.) {
          float away = distance(cameraPosition, vRain), dry = 0.;
          // 取附近 12 點平均，乾濕交界才會柔和
          float spin = rnd(floor(vRain.xz * 40.)) * 6.2832;
          for (int i = 0; i < 12; i++) {
            float k = spin + float(i) * 2.4, reach = .75 * sqrt((float(i) + .5) / 12.);
            dry += step(.7, roofAt(vRain.xz + vec2(cos(k), sin(k)) * reach) - vRain.y) / 12.;
          }
          float flat_ = smoothstep(.75, .95, abs(normalize(cross(dFdx(vRain), dFdy(vRain))).y));
          float open = wet * (1. - dry) * flat_;
          float puddle = smoothstep(.5, .68, smoothNoise(vRain.xz * .33) * .7 + smoothNoise(vRain.xz * 1.1) * .3) * (1. - smoothstep(50., 140., away));
          float glance = pow(1. - clamp(normalize(cameraPosition - vRain).y, 0., 1.), 3.);
          outgoingLight *= 1. - open * (.24 + .12 * puddle);
          outgoingLight = mix(outgoingLight, skyLow * .8, open * (.05 + glance * (.2 + .5 * puddle)));
        }
        #include <opaque_fragment>`);
  };
  return material;
}

/** 雨絲與遮蔽圖。畫面只在下雨時持續更新。 */
export class Rain {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private target = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: new THREE.DepthTexture(1024, 1024) });
  private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, TOP + 5);
  private plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private wait = 0;
  stale = true;

  constructor(mobile: boolean) {
    this.target.texture.generateMipmaps = false;
    wetness.cover.value = this.target.depthTexture;
    const g = new THREE.InstancedBufferGeometry(), n = mobile ? 3000 : 9000, seed = new Float32Array(n * 3);
    // 固定亂數，每次畫面一致
    let r = 7;
    for (let i = 0; i < seed.length; i++) seed[i] = (r = (r * 16807) % 2147483647) / 2147483647;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 3));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...wetness, time: { value: 0 } },
      vertexShader: `
        attribute vec3 seed; uniform float time; varying float a; ${SHELTER}
        void main() {
          const vec3 box = vec3(44., 26., 44.);
          vec3 fall = normalize(vec3(.1, -1., .05));
          float speed = 13. + seed.x * 5.;
          vec3 p = cameraPosition + mod(seed * box + fall * speed * time - cameraPosition, box) - box * .5;
          float d = distance(p, cameraPosition);
          vec3 side = normalize(cross(fall, p - cameraPosition));
          a = smoothstep(1.2, 4., d) * (1. - smoothstep(13., 22., d)) * step(roofAt(p.xz), p.y);
          p += side * position.x * (.0025 + d * .0005) - fall * position.y * (.45 + seed.y * .4);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        uniform float wet; uniform vec3 skyLow; varying float a;
        void main() {
          if (a <= .01) discard;
          gl_FragColor = vec4(skyLow * 1.12 + .03, a * wet * .42);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  /** 回傳這一格是否需要重畫；約每秒 30 格，並尊重「減少動態效果」設定 */
  tick(dt: number) {
    this.mesh.visible = wetness.wet.value > 0.02;
    if (!this.mesh.visible || this.still) return false;
    this.wait += dt;
    if (this.wait < 0.03) return false;
    this.mesh.material.uniforms.time!.value += this.wait;
    this.wait = 0;
    return true;
  }

  /** 由上往下拍一張深度圖，知道哪裡有屋頂。只在範圍或細部等級改變時重拍 */
  survey(renderer: THREE.WebGLRenderer, scene: THREE.Scene, x: number, z: number, radius: number) {
    const a = wetness.area.value;
    if (!this.mesh.visible || (!this.stale && a.x === x && a.y === z && a.z === radius)) return;
    this.stale = false;
    a.set(x, z, radius);
    Object.assign(this.eye, { left: -radius, right: radius, top: radius, bottom: -radius });
    this.eye.updateProjectionMatrix();
    this.eye.position.set(x, TOP, z);
    this.eye.rotation.set(-Math.PI / 2, 0, 0);
    this.eye.updateMatrixWorld();
    this.mesh.visible = false;
    scene.overrideMaterial = this.plain;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.eye);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    this.mesh.visible = true;
  }
}
