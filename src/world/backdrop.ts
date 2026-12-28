import * as THREE from 'three';

/**
 * 淡墨遠景：西側是山，東側是海面與天光，濃淡由遠到近。
 * 山稜線為意象，不代表實際地形。
 */
export function buildBackdrop(high: THREE.Color, low: THREE.Color, cloud: { value: number }) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { high: { value: high }, low: { value: low }, cloud },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec3 p; uniform vec3 high, low; uniform float cloud;
      float h(float n){ return fract(sin(n) * 43758.5453); }
      float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(i), h(i+1.), f); }
      float ridge(float a, float k){ return n1(a*4.+k)*.55 + n1(a*11.+k*3.)*.28 + n1(a*31.+k*7.)*.1; }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+1.), f.x), f.y); }
      void main(){
        vec3 d = normalize(p);
        float az = atan(d.x, -d.z), y = d.y;
        vec3 c = mix(low, high, smoothstep(.0, .55, y));
        if (cloud > 0.) {
          vec2 q = d.xz / (max(y, 0.) + .22) * 1.6;
          float puff = n2(q)*.5 + n2(q*2.1+7.)*.3 + n2(q*4.3+3.)*.2;
          vec3 grey = mix(high, low, .35 + puff * .75) * (.86 + puff * .22);
          c = mix(c, grey, cloud * smoothstep(.02, .3, y));
        }
        float west = smoothstep(.15, .75, -d.x);
        vec3 ink = mix(high, low, .25) * .72;
        for (int i = 0; i < 4; i++) {
          float k = float(i), top = (ridge(az, k*17.+3.) * (.26 - k*.045) + .015) * west;
          float body = smoothstep(.004, -.004, y - top);
          float wash = smoothstep(top - .16, top, y);
          c = mix(c, ink, body * wash * (.2 + k*.13) * (1. - cloud * .45));
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), material);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}
