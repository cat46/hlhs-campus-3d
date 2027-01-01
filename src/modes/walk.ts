import * as THREE from 'three';
import { edgeDistance, floorAt, inside, type Building, type Campus, type Point } from '../data/campus.ts';
import type { Relief } from '../world/terrain.ts';
import { CLIMB, Collider, DROP } from './collider.ts';

const EYE = 1.55, WALK = 3.4, RUN = 7;
const KEYS: Record<string, [ahead: number, side: number, turn: number]> = { KeyW: [1, 0, 0], ArrowUp: [1, 0, 0], KeyS: [-1, 0, 0], ArrowDown: [-1, 0, 0], KeyA: [0, -1, 0], KeyD: [0, 1, 0], ArrowLeft: [0, 0, 1], ArrowRight: [0, 0, -1] };

/** 第一人稱步行：鍵盤或虛擬搖桿移動，拖曳轉向。範圍是校園、田徑場，以及校門外往宿舍與音樂文化館的路 */
export class WalkMode {
  on = false;
  yaw = 0;
  readonly feet = new THREE.Vector3();
  private pitch = 0;
  private eye = 0;
  private held = new Set<string>();
  private stick = { x: 0, y: 0 };
  private fresh = false;
  private world: Collider;
  private camera: THREE.PerspectiveCamera;
  private campus: Campus;
  private relief: Relief;

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement, stick: HTMLElement, campus: Campus, relief: Relief, roots: THREE.Object3D[], leave: () => void) {
    this.camera = camera;
    this.campus = campus;
    this.relief = relief;
    this.world = new Collider(roots);
    addEventListener('keydown', (e) => {
      if (!this.on || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, dialog')) return;
      if (e.code === 'Escape') leave();
      if (KEYS[e.code] || e.key === 'Shift') { this.held.add(e.key === 'Shift' ? 'Shift' : e.code); if (e.key !== 'Shift') e.preventDefault(); }
    });
    addEventListener('keyup', (e) => this.held.delete(e.key === 'Shift' ? 'Shift' : e.code));
    addEventListener('blur', () => this.held.clear());

    // 拖曳轉向：手機手指往左滑，視線往右
    let look = -1, px = 0, py = 0;
    dom.addEventListener('pointerdown', (e) => { if (this.on && look < 0) { look = e.pointerId; px = e.clientX; py = e.clientY; dom.setPointerCapture(e.pointerId); } });
    dom.addEventListener('pointermove', (e) => {
      if (!this.on || e.pointerId !== look) return;
      const k = 0.0042;
      this.yaw += (e.clientX - px) * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - py) * k, -1.2, 1.2);
      px = e.clientX; py = e.clientY;
      this.fresh = true;
    });
    for (const n of ['pointerup', 'pointercancel']) dom.addEventListener(n, (e) => { if ((e as PointerEvent).pointerId === look) look = -1; });

    const knob = stick.firstElementChild as HTMLElement;
    let thumb = -1;
    const move = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect(), max = r.width * 0.32;
      let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
      const l = Math.hypot(x, y);
      if (l > max) { x *= max / l; y *= max / l; }
      this.stick = { x: x / max, y: y / max };
      knob.style.translate = `${x}px ${y}px`;
    };
    stick.addEventListener('pointerdown', (e) => { if (thumb >= 0) return; thumb = e.pointerId; stick.setPointerCapture(thumb); move(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === thumb) move(e); });
    const release = (e: PointerEvent) => { if (e.pointerId !== thumb) return; thumb = -1; this.stick = { x: 0, y: 0 }; knob.style.translate = ''; };
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);
  }

  /** 移到 [東, 北] 附近最近的空地，面向 facing；四周都站不了人時回傳 false */
  place(p: Point, facing?: Point): boolean {
    for (let ring = 0; ring <= 40; ring++) for (let i = 0, n = Math.max(1, ring * 6); i < n; i++) {
      const a = (i / n) * Math.PI * 2, e = p[0] + Math.cos(a) * ring * 0.8, n2 = p[1] + Math.sin(a) * ring * 0.8;
      if (!this.open([e, n2])) continue;
      this.world.prepare(e, -n2, 30);
      const level = this.relief(e, -n2), y = this.world.ground(e, -n2, level + 1.2, 3);
      if (y === null || Math.abs(y - level) > 1) continue;
      const at = new THREE.Vector3(e, y, -n2);
      if (this.world.push(at) > 0.001) continue;
      this.feet.copy(at);
      this.eye = y;
      if (facing) this.yaw = Math.atan2(-(facing[0] - e), facing[1] - n2);
      this.pitch = 0;
      return (this.fresh = true);
    }
    return false;
  }

  /** 站到某棟前面：先試第一個視角的方向，再試四面，挑看得到整棟的位置 */
  visit(b: Building): boolean {
    if (b.visit && this.place(b.visit, b.center)) return true;
    const a = THREE.MathUtils.degToRad(b.heading), s = Math.sin(a), c = Math.cos(a);
    // 區域座標的方向換成 [東, 北]；Z 負向為正面
    const sides: Point[] = [[-c, s], [s, c], [-s, -c], [c, -s]];
    const first = b.detail?.views[0]?.eye;
    if (first && b.detail) {
      const e = b.detail.origin[0] + first[0] * s + first[1] * c - b.center[0], n = b.detail.origin[1] + first[0] * c - first[1] * s - b.center[1], l = Math.hypot(e, n) || 1;
      sides.unshift([e / l, n / l]);
    }
    for (const strict of [true, false]) for (const [e, n] of sides) {
      const half = Math.max(...b.footprint.map((p) => (p[0] - b.center[0]) * e + (p[1] - b.center[1]) * n));
      for (const back of [18, 13, 9]) {
        const p: Point = [b.center[0] + e * (half + back), b.center[1] + n * (half + back)];
        if (!this.place(p, b.center)) continue;
        const at: Point = [this.feet.x, -this.feet.z], gap = edgeDistance(at, b.footprint);
        if (!strict) return true;
        if (gap < 7 || gap > 26) continue;
        const eye = new THREE.Vector3(this.feet.x, this.feet.y + EYE + 1, this.feet.z);
        this.world.prepare(eye.x, eye.z, 40);
        if (this.world.sight(eye, new THREE.Vector3(b.center[0], eye.y, -b.center[1])) > gap * 0.8) return true;
      }
    }
    return false;
  }

  private bounded(p: Point) { return inside(p, this.campus.site.campus) || inside(p, this.campus.site.stadium.ground) || this.campus.site.outside.areas.some((a) => inside(p, a.shape)); }
  /** 露天、可以直接到達的地點 */
  private open(p: Point) { return this.bounded(p) && !this.campus.buildings.some((b) => inside(p, b.footprint) || edgeDistance(p, b.footprint) < 0.8); }

  /** 這個位置與高度是否可以站人 */
  private allowed(x: number, z: number, y: number) {
    const p: Point = [x, -z];
    if (!this.bounded(p)) return false;
    const b = this.campus.buildings.find((v) => inside(p, v.footprint));
    if (!b) return true;
    const f = floorAt(b, y);
    return b.zone !== 'dorm' && b.open?.value !== false && f <= b.floors.value && !b.closedFloors?.value.includes(f);
  }

  private step(dx: number, dz: number) {
    const to = this.feet.clone();
    to.x += dx; to.z += dz;
    this.world.push(to);
    const g = this.world.ground(to.x, to.z, this.feet.y + CLIMB, CLIMB + DROP);
    if (g === null || !this.allowed(to.x, to.z, g)) return false;
    to.y = g;
    // 換到新高度後可能碰到旁邊的扶手，再確認一次
    this.world.push(to);
    if (Math.hypot(to.x - this.feet.x, to.z - this.feet.z) > 0.35) return false;
    this.feet.copy(to);
    return true;
  }

  /** 走一段水平距離，遇到牆就沿牆滑動 */
  advance(dx: number, dz: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let i = 0; i < n; i++) if (!this.step(dx / n, dz / n) && !this.step(dx / n, 0) && !this.step(0, dz / n)) break;
    this.world.prepare(this.feet.x, this.feet.z, 30, true);
  }
  hit(a: THREE.Vector3, b: THREE.Vector3) { return this.world.hit(a, b); }
  /** 落點附近能不能站人；可以時回傳腳底位置 */
  standable(p: THREE.Vector3): THREE.Vector3 | null {
    const at = p.clone(), y = this.world.ground(p.x, p.z, p.y + 0.3, 1);
    if (y === null) return null;
    at.y = y;
    this.world.push(at);
    const g = this.world.ground(at.x, at.z, y + CLIMB, 1);
    return g !== null && Math.abs(g - p.y) < 0.5 && Math.hypot(at.x - p.x, at.z - p.z) < 0.6 && this.allowed(at.x, at.z, g) ? at.setY(g) : null;
  }

  update(dt: number): boolean {
    let ahead = -this.stick.y, side = this.stick.x, turn = 0;
    for (const k of this.held) { const v = KEYS[k]; if (v) { ahead += v[0]; side += v[1]; turn += v[2]; } }
    const force = Math.min(1, Math.hypot(ahead, side));
    this.yaw += turn * dt * 1.7;
    const before = this.eye, x = this.feet.x, z = this.feet.z;
    if (force > 0.08) {
      // 搖桿推到底就是快走
      const pace = (this.held.has('Shift') || Math.hypot(this.stick.x, this.stick.y) > 0.97 ? RUN : WALK) * force * dt, l = Math.hypot(ahead, side);
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = ((-s * ahead + c * side) / l) * pace, dz = ((-c * ahead - s * side) / l) * pace;
      this.advance(dx, dz);
    }
    this.eye += (this.feet.y - this.eye) * (1 - Math.exp(-dt * 12));
    if (Math.abs(this.feet.y - this.eye) < 0.002) this.eye = this.feet.y;
    const moved = this.fresh || !!turn || this.eye !== before || this.feet.x !== x || this.feet.z !== z;
    this.fresh = false;
    if (moved) this.apply();
    return moved;
  }

  apply() {
    this.camera.position.set(this.feet.x, this.eye + EYE, this.feet.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
  /** 沿折線每半公尺取一個地面上的點 */
  trace(path: Point[]): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    let y: number | null = null;
    path.forEach(([e1, n1], i) => {
      const [e0, n0] = path[Math.max(0, i - 1)]!, n = Math.max(1, Math.ceil(Math.hypot(e1 - e0, n1 - n0) / 0.5));
      this.world.prepare(e1, -n1, 30);
      for (let k = i ? 1 : n; k <= n; k++) {
        const x = e0 + ((e1 - e0) * k) / n, z = -(n0 + ((n1 - n0) * k) / n), low: number = y ?? this.relief(x, z) + 0.7;
        y = this.world.ground(x, z, low + CLIMB, CLIMB + 1.5) ?? low;
        out.push(new THREE.Vector3(x, y, z));
      }
    });
    return out;
  }
  /** 帶路時由外部移動；ease 為轉向的比例，1 是立刻轉到 */
  carry(p: THREE.Vector3, yaw: number, ease: number, pitch = 0) {
    this.feet.copy(p);
    if (ease === 1) this.eye = p.y;
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * ease;
    this.pitch += (pitch - this.pitch) * ease;
    this.fresh = true;
  }

  /** 由外部（頭戴裝置）移動後，讓畫面跟上 */
  sync() { this.eye = this.feet.y; this.pitch = 0; this.fresh = true; }
  halt() { this.held.clear(); this.stick = { x: 0, y: 0 }; }
}
