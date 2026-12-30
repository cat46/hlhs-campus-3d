import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** 鳥瞰環繞。飛行途中只要使用者一操作就立刻交還控制。 */
export class OrbitMode {
  readonly controls: OrbitControls;
  private flight: { t: number; secs: number; p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; arc: number } | null = null;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private camera: THREE.PerspectiveCamera, dom: HTMLElement, private changed: () => void) {
    const c = (this.controls = new OrbitControls(camera, dom));
    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.minDistance = 3;
    c.maxDistance = 620;
    c.maxPolarAngle = 1.5;
    c.zoomToCursor = true;
    c.addEventListener('start', () => (this.flight = null));
    c.addEventListener('change', changed);
  }

  fly(target: THREE.Vector3, distance: number, azimuth: number, pitch: number, secs = 1.4) {
    const p1 = target.clone().add(new THREE.Vector3(Math.sin(azimuth) * Math.cos(pitch), Math.sin(pitch), Math.cos(azimuth) * Math.cos(pitch)).multiplyScalar(distance));
    this.go(p1, target, secs);
  }

  /** arc：途中拉高的公尺數，避免穿過建築 */
  go(p1: THREE.Vector3, target: THREE.Vector3, secs = 1.4, arc = 0) {
    if (this.still || secs === 0) {
      this.camera.position.copy(p1);
      this.controls.target.copy(target);
      this.settle();
    } else this.flight = { t: 0, secs, p0: this.camera.position.clone(), p1, t0: this.controls.target.clone(), t1: target.clone(), arc };
    this.changed();
  }

  home(secs = 1.4) {
    const tall = this.camera.aspect < 1.3;
    // 由海側朝西望，遠景是淡墨山影
    // 直式畫面窄，依寬高比退遠，讓各棟都進到畫面
    this.fly(new THREE.Vector3(tall ? -8 : -28, 0, tall ? -12 : 6), tall ? THREE.MathUtils.clamp(370 / this.camera.aspect, 290, 540) : 250, 1.02, tall ? 0.42 : 0.36, secs);
  }

  /** 交給步行時停下飛行與操作 */
  pause(on: boolean) { this.flight = null; this.controls.enabled = !on; }

  get flying() { return !!this.flight; }
  /** 繞著注視點慢慢轉 */
  drift(angle: number) {
    const t = this.controls.target;
    this.camera.position.sub(t).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle).add(t);
    this.changed();
  }

  azimuth = () => this.controls.getAzimuthalAngle();

  update(dt: number): boolean {
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.secs);
      const k = f.t * f.t * (3 - 2 * f.t);
      this.camera.position.lerpVectors(f.p0, f.p1, k);
      this.camera.position.y += Math.sin(Math.PI * k) * f.arc;
      this.controls.target.lerpVectors(f.t0, f.t1, k);
      if (f.t === 1) this.flight = null;
    }
    return this.settle() || !!f;
  }

  /** 近看可以仰望，但鏡頭不會鑽進地面 */
  private settle() {
    const c = this.controls, d = this.camera.position.distanceTo(c.target);
    c.maxPolarAngle = d > 60 ? 1.5 : Math.min(2.1, Math.acos(THREE.MathUtils.clamp((0.6 - c.target.y) / d, -1, 1)));
    return c.update();
  }
}
