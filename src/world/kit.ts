import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Shade = number | ((x: number, y: number, z: number) => number);
export interface Hole { x: number; y: number; w: number; h: number; round?: number }

/** 建築零件箱：相同材質合併成一個網格，重複零件用 InstancedMesh */
export class Kit {
  private solid = new Map<string, THREE.BufferGeometry[]>();
  private parts = new Map<string, { geo: THREE.BufferGeometry; mat: string; at: THREE.Matrix4[] }>();
  /** 設定後，加入的零件都會套用這個變形 */
  warp?: THREE.Matrix4;
  private materials: Record<string, THREE.Material>;
  constructor(materials: Record<string, THREE.Material>) { this.materials = materials; }

  /** shade 把簷下與走廊的柔和暗部預先寫進頂點色，手機也能用 */
  add(mat: string, geo: THREE.BufferGeometry, shade: Shade = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.fill(typeof shade === 'number' ? shade : shade(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (this.warp) g.applyMatrix4(this.warp);
    const list = this.solid.get(mat);
    if (list) list.push(g); else this.solid.set(mat, [g]);
  }
  /** 以兩個對角決定的方塊 */
  box(mat: string, a: [number, number, number], b: [number, number, number], shade: Shade = 1) {
    const g = new THREE.BoxGeometry(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
    this.add(mat, g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), shade);
  }
  /** 沿 X 的牆，開口是真的挖空 */
  wall(mat: string, x0: number, x1: number, y0: number, y1: number, z: number, thick: number, holes: Hole[] = [], shade: Shade = 1) {
    this.add(mat, panel(x1 - x0, y1 - y0, thick, holes.map((h) => ({ ...h, x: h.x - x0, y: h.y - y0 }))).translate(x0, y0, z), shade);
  }
  /** 沿 Z 的牆 */
  sideWall(mat: string, z0: number, z1: number, y0: number, y1: number, x: number, thick: number, holes: Hole[] = [], shade: Shade = 1) {
    this.add(mat, panel(z1 - z0, y1 - y0, thick, holes.map((h) => ({ ...h, x: z1 - h.x - h.w, y: h.y - y0 }))).rotateY(Math.PI / 2).translate(x, y0, z1), shade);
  }
  part(key: string, mat: string, make: () => THREE.BufferGeometry, x: number, y: number, z: number, turn = 0, scale = 1) {
    let p = this.parts.get(key);
    if (!p) this.parts.set(key, (p = { geo: make(), mat, at: [] }));
    const m = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z);
    p.at.push(this.warp ? m.premultiply(this.warp) : m);
  }
  /** 讓已加入的零件貼合地形：合併的面交給 geo 變形，重複零件整個升降 */
  reshape(geo: (g: THREE.BufferGeometry) => THREE.BufferGeometry, height: (x: number, z: number) => number) {
    for (const [m, list] of this.solid) this.solid.set(m, list.map(geo));
    for (const { at } of this.parts.values()) for (const m of at) m.elements[13] += height(m.elements[12], m.elements[14]);
  }
  build(id?: string) {
    const group = new THREE.Group();
    const put = (m: THREE.Mesh, mat: string) => { m.castShadow = mat !== 'glass' && mat !== 'pane'; m.receiveShadow = true; m.userData.mat = mat; if (id) m.userData.id = id; group.add(m); };
    for (const [mat, list] of this.solid) put(new THREE.Mesh(mergeGeometries(list)!, this.materials[mat]), mat);
    for (const { geo, mat, at } of this.parts.values()) {
      if (!geo.getAttribute('color')) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(1), 3));
      const m = new THREE.InstancedMesh(geo, this.materials[mat], at.length);
      at.forEach((x, i) => m.setMatrixAt(i, x));
      m.computeBoundingSphere();
      put(m, mat);
    }
    return group;
  }
}

export function panel(w: number, h: number, thick: number, holes: Hole[]) {
  const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(w, h), new THREE.Vector2(0, h)]);
  holes.forEach((a, i) => holes.slice(i + 1).forEach((b) => {
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) throw new Error(`牆面開口重疊：x=${a.x.toFixed(2)} 與 ${b.x.toFixed(2)}`);
  }));
  for (const o of holes) {
    const p = new THREE.Path(), r = o.round ?? 0, x1 = o.x + o.w, y1 = o.y + o.h;
    p.moveTo(o.x, y1);
    p.lineTo(o.x, o.y + r);
    if (r) p.absarc(o.x + r, o.y + r, r, Math.PI, 1.5 * Math.PI, false);
    p.lineTo(x1 - r, o.y);
    if (r) p.absarc(x1 - r, o.y + r, r, 1.5 * Math.PI, 2 * Math.PI, false);
    p.lineTo(x1, y1);
    p.closePath();
    s.holes.push(p);
  }
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -thick / 2);
}

/** 柱頭與梁之間的弧形托座 */
export function haunch(r: number, thick: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(r, 0);
  s.absarc(r, -r, r, Math.PI / 2, Math.PI, false);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -thick / 2);
}

export const boxes = (list: [x: number, y: number, z: number, w: number, h: number, d: number][]) =>
  mergeGeometries(list.map(([x, y, z, w, h, d]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)))!;
