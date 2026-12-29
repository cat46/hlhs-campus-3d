import * as THREE from 'three';
import type { Point } from '../data/campus.ts';

/** [東, 北] 公尺 → 場景座標：X 向東、Y 向上、Z 向南 */
export const toWorld = ([e, n]: Point, y = 0) => new THREE.Vector3(e, y, -n);

export function prism(points: Point[], bottom: number, top: number, holes: Point[][] = []) {
  const flat = (p: Point[]) => p.map(([e, n]) => new THREE.Vector2(e, n)), shape = new THREE.Shape(flat(points));
  shape.holes.push(...holes.map((h) => new THREE.Path(flat(h))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
  return g.rotateX(-Math.PI / 2).translate(0, bottom, 0);
}

/** 沿折線鋪出帶狀路面，轉角以圓盤補滿 */
export function ribbon(line: Point[], width: number, y: number) {
  const parts: THREE.BufferGeometry[] = [];
  line.forEach((p, i) => {
    parts.push(new THREE.CircleGeometry(width / 2, 20).rotateX(-Math.PI / 2).translate(p[0], y, -p[1]));
    const n = line[i + 1];
    if (!n) return;
    const dx = n[0] - p[0], dz = -(n[1] - p[1]);
    parts.push(new THREE.PlaneGeometry(Math.hypot(dx, dz), width).rotateX(-Math.PI / 2).rotateY(-Math.atan2(dz, dx)).translate((p[0] + n[0]) / 2, y, -(p[1] + n[1]) / 2));
  });
  return parts;
}

/** 往外或往內平移輪廓；d 為正時外擴 */
export function offset(points: Point[], d: number): Point[] {
  const area = points.reduce((s, a, i) => { const b = points[(i + 1) % points.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const s = Math.sign(area) * d, n = points.length;
  const normal = (a: Point, b: Point): Point => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  return points.map((p, i) => {
    const u = normal(points[(i + n - 1) % n]!, p), v = normal(p, points[(i + 1) % n]!);
    const k = Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]);
    return [p[0] + ((u[0] + v[0]) / k) * s, p[1] + ((u[1] + v[1]) / k) * s];
  });
}
