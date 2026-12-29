import * as THREE from 'three';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const aoShader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth; uniform mat4 proj, inv; uniform vec2 px;
vec3 at(vec2 uv) { uv = (floor(uv * 2. / px) + .5) * px * .5; vec4 p = inv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
vec3 closer(vec3 a, vec3 b) { return abs(a.z) < abs(b.z) ? a : b; }
void main() {
  vec3 p = at(vUv);
  float fade = 1. - smoothstep(90., 200., -p.z);
  if (fade <= 0.) { gl_FragColor = vec4(1.); return; }
  vec3 dx = closer(at(vUv + vec2(px.x, 0.)) - p, p - at(vUv - vec2(px.x, 0.)));
  vec3 dy = closer(at(vUv + vec2(0., px.y)) - p, p - at(vUv - vec2(0., px.y)));
  vec3 n = normalize(cross(dx, dy));
  const float R = 1.5;
  vec2 r = min(vec2(proj[0][0], proj[1][1]) * .5 * R / -p.z, vec2(.12));
  // 4x4 一組的旋轉，後面剛好用 4x4 平均抵銷，不留條紋
  vec2 c = mod(floor(gl_FragCoord.xy), 4.);
  float turn = 6.2832 * mod((c.x + c.y * 4.) * 7., 16.) / 16.;
  float sum = 0.;
  for (int i = 0; i < 14; i++) {
    float f = (float(i) + .5) / 14., a = turn + f * 6.2832 * 5.;
    vec3 d = at(vUv + vec2(cos(a), sin(a)) * r * f) - p;
    float l = length(d);
    sum += max(0., (dot(n, d) + p.z * .0015) / (l + .001) - .14) * (1. - smoothstep(R * .5, R * 1.6, l));
  }
  gl_FragColor = vec4(vec3(1. - min(.55, sum / 14. * 1.5) * fade), 1.);
}`;

const outShader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor, tDepth, tAO; uniform vec2 px; uniform float near, far;
float z(vec2 uv) { float d = texture2D(tDepth, uv).r; return near * far / (far - d * (far - near)); }
void main() {
  float c = z(vUv), sum = 0., w = 0.;
  for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
    vec2 uv = vUv + (vec2(x, y) + .5) * px;
    float k = max(.001, 1. - abs(z(uv) - c) / (.02 * c + .1));
    sum += texture2D(tAO, uv).r * k; w += k;
  }
  // 極細邊緣的像素可能過亮、算出極大負值或無效值（NaN），會變成白點：改用鄰近顏色。NaN 的比較一律為否，所以條件寫成「在範圍內才採用」
  vec3 lit = texture2D(tColor, vUv).rgb, top = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 o = i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.); vec3 q = texture2D(tColor, vUv + o * px).rgb; if (q.r + q.g + q.b > top.r + top.g + top.b) top = q; }
  vec3 cap = top * 1.15 + .02;
  gl_FragColor = vec4((min(lit.r, min(lit.g, lit.b)) >= 0. && lit.r <= cap.r && lit.g <= cap.g && lit.b <= cap.b ? lit : top) * (sum / w), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** 電腦專用的即時環境遮蔽。手機不會載入這個檔案。 */
export function createAO(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const color = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture });
  const occlusion = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const px = { value: new THREE.Vector2() }, tDepth = { value: depthTexture };
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const ao = pass(aoShader, { tDepth, px, proj: { value: camera.projectionMatrix }, inv: { value: camera.projectionMatrixInverse } });
  const near = { value: 1 }, far = { value: 1 };
  const out = pass(outShader, { tColor: { value: color.texture }, tDepth, tAO: { value: occlusion.texture }, px, near, far });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ao), stage = new THREE.Scene(), flat = new THREE.Camera();
  quad.frustumCulled = false;
  stage.add(quad);
  return {
    size(w: number, h: number, ratio: number) {
      const W = Math.floor(w * ratio), H = Math.floor(h * ratio);
      color.setSize(W, H);
      occlusion.setSize(W >> 1, H >> 1);
      px.value.set(2 / W, 2 / H);
    },
    render() {
      near.value = camera.near;
      far.value = camera.far;
      renderer.setRenderTarget(color);
      renderer.render(scene, camera);
      quad.material = ao;
      renderer.setRenderTarget(occlusion);
      renderer.render(stage, flat);
      quad.material = out;
      renderer.setRenderTarget(null);
      renderer.render(stage, flat);
    },
  };
}
