import * as THREE from 'three';
import type { Point, Terrain } from '../data/campus.ts';

const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils;
export type Relief = (x: number, z: number) => number;

/** 校園西南側的低地：小操場、體育館、藝能大樓與球場。回傳區域座標（與綜合大樓相同）中，地面相對大門側的高度（0 或負值） */
function localRelief({ drop, edge, far, sea, back }: Terrain): Relief {
  const { west } = back;
  return (x, z) => {
    const i = Math.max(1, edge.findIndex(([at]) => z < at)), [z0, hi0, lo0] = edge[i - 1]!, [z1, hi1, lo1] = edge[z >= edge.at(-1)![0] ? edge.length - 1 : i]!;
    const t = z >= z1 ? 1 : clamp((z - z0) / (z1 - z0), 0, 1), face = lerp(west.at, back.at + (x - back.x) * back.slope, smoothstep(x, west.x[0], west.x[1]));
    return -drop.value * (1 - smoothstep(x, lerp(lo0, lo1, t), lerp(hi0, hi1, t))) * smoothstep(x, far[0], far[1]) * (1 - smoothstep(z, sea[0], sea[1])) * smoothstep(z, face - back.inset[1], face - back.inset[0]);
  };
}

/** 場景座標換成某個原點與朝向的區域座標 */
function toLocal([e, n]: Point, heading: number) {
  const a = degToRad(heading), s = Math.sin(a), c = Math.cos(a);
  return (x: number, z: number): Point => { const u = x - e, v = -z - n; return [u * s + v * c, u * c - v * s]; };
}

/** 仁愛樓一帶：由忠孝樓後方往海側下降，東北端回升到和平樓的高度 */
function renaiRelief({ renai: { drop, top, foot, east }, sea }: Terrain): Relief {
  return (x, z) => {
    const i = Math.max(1, east.findIndex(([at]) => z < at)), [z0, a0, b0] = east[i - 1]!, [z1, a1, b1] = east[z >= east.at(-1)![0] ? east.length - 1 : i]!;
    const t = z >= z1 ? 1 : clamp((z - z0) / (z1 - z0), 0, 1), a = lerp(a0, a1, t), b = lerp(b0, b1, t);
    return -drop * clamp((z - top) / (foot - top), 0, 1) * clamp((b - x) / (b - a), 0, 1) * smoothstep(x, -110, -60) * (1 - smoothstep(z, sea[0], sea[1]));
  };
}

/** 整片低地，改用場景座標（X 向東、Z 向南） */
export function worldRelief(t: Terrain): Relief {
  const f = localRelief(t), g = renaiRelief(t), p = toLocal(t.origin, t.heading), q = toLocal(t.renai.origin, t.renai.heading);
  return (x, z) => { const low = f(...p(x, z)), v = q(x, z); return Math.min(low, g(...v)); };
}

/** 把場景座標的起伏換成某棟建築的區域座標 */
export function localGround([e, n]: Point, heading: number, relief: Relief): Relief {
  const a = degToRad(heading), s = Math.sin(a), c = Math.cos(a);
  return (x, z) => relief(e + x * s + z * c, -(n + x * c - z * s));
}

/** 場景座標的一點離最近的邊坡多遠，供判斷哪些邊需要細分；高地與低地的平坦處不必切 */
export function reach(t: Terrain): (x: number, z: number) => number {
  const main = toLocal(t.origin, t.heading), side = toLocal(t.renai.origin, t.renai.heading), bottom = Math.min(t.back.west.at, t.back.at + (t.back.west.x[0] - t.back.x) * t.back.slope) - t.back.inset[1], right = Math.max(...t.edge.map((r) => r[1]));
  // 各段邊坡的外框 [x0, z0, x1, z1]
  const boxes = t.edge.slice(1).map(([z1, hi1, lo1], i) => { const [z0, hi0, lo0] = t.edge[i]!; return [Math.min(lo0, lo1), i ? z0 : bottom, Math.max(hi0, hi1), z1]; });
  const last = t.edge.at(-1)!;
  boxes.push([last[2], last[0], last[1], t.sea[1]], [t.far[0], bottom, t.far[1], t.sea[1]], [t.far[0], t.sea[0], right, t.sea[1]], [t.far[0], bottom, right, t.back.at + 2]);
  const { top, foot, east } = t.renai, wide = Math.max(...east.map((r) => r[2]));
  const near = [[-60, top, wide, foot], ...east.slice(1).map(([z1, a1, b1], i) => { const [z0, a0, b0] = east[i]!; return [Math.min(a0, a1), i ? z0 : foot, Math.max(b0, b1), z1]; }), [east.at(-1)![1], east.at(-1)![0], wide, t.sea[1]], [-112, t.sea[0] - 25, wide, t.sea[1] + 25]];
  const away = (list: number[][], [p, q]: Point) => Math.min(...list.map(([x0, z0, x1, z1]) => Math.hypot(Math.max(0, x0! - p, p - x1!), Math.max(0, z0! - q, q - z1!))));
  return (x, z) => Math.min(away(boxes, main(x, z)), away(near, side(x, z)));
}

/**
 * 讓平面圖形貼著地形起伏。先把起伏處的三角形切細再升降；
 * error 為容許的高度誤差。要不要切只看邊的兩端，相鄰三角形判斷一致，不會產生裂縫。
 */
export function drape(geo: THREE.BufferGeometry, relief: Relief, around?: (x: number, z: number) => number, error = around ? 0.03 : 0.008) {
  const src = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(src.attributes).filter((n) => n !== 'uv');
  type V = Record<string, number[]>;
  const out: Record<string, number[]> = Object.fromEntries(names.map((n) => [n, []]));
  const read = (i: number): V => Object.fromEntries(names.map((n) => { const a = src.getAttribute(n) as THREE.BufferAttribute; return [n, [a.getX(i), a.getY(i), a.getZ(i)]]; }));
  const middle = (a: V, b: V): V => Object.fromEntries(names.map((n) => [n, a[n]!.map((v, i) => (v + b[n]![i]!) / 2)]));
  const at = (v: V) => relief(v.position![0]!, v.position![2]!);
  const split = (a: V, b: V) => {
    const [ax, , az] = a.position as [number, number, number], [bx, , bz] = b.position as [number, number, number], len = Math.hypot(ax - bx, az - bz);
    if (len < (around ? 0.8 : 0.5)) return false;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (around && len > 8 + 2 * around(mx, mz)) return true;
    if (!around && len > 4) return true;
    // 只看中點會漏掉 S 形的起伏，前後四分之一處也要看
    const ya = at(a), yb = at(b);
    return [0.5, 0.25, 0.75].some((f) => Math.abs(relief(ax + (bx - ax) * f, az + (bz - az) * f) - ya - (yb - ya) * f) > error);
  };
  const p3 = (v: V) => new THREE.Vector3(...(v.position as [number, number, number]));
  const area = (a: V, b: V, c: V) => p3(b).sub(p3(a)).cross(p3(c).sub(p3(a))).length();
  const emit = (v: V) => {
    const [x, y, z] = v.position as [number, number, number], n = v.normal!;
    for (const k of names) {
      if (k === 'position') out[k]!.push(x, y + relief(x, z), z);
      else if (k === 'normal' && n[1]! > 0.9) { const e = 0.2, m = new THREE.Vector3((relief(x - e, z) - relief(x + e, z)) / (2 * e), 1, (relief(x, z - e) - relief(x, z + e)) / (2 * e)).normalize(); out[k]!.push(m.x, m.y, m.z); }
      else out[k]!.push(...v[k]!);
    }
  };
  const stack: [V, V, V][] = [];
  for (let i = 0; i < src.getAttribute('position').count; i += 3) stack.push([read(i), read(i + 1), read(i + 2)]);
  while (stack.length) {
    const [a, b, c] = stack.pop()!;
    // 三點共線的面看不見，且會切不完
    if (area(a, b, c) < 1e-5) continue;
    // 全校地坪的底面永遠看不到
    if (around && [a, b, c].every((v) => v.normal![1]! < -0.9)) continue;
    const ab = split(a, b), bc = split(b, c), ca = split(c, a), n = +ab + +bc + +ca;
    if (!n) { emit(a); emit(b); emit(c); continue; }
    if (n === 3) { const p = middle(a, b), q = middle(b, c), r = middle(c, a); stack.push([a, p, r], [p, b, q], [r, q, c], [p, q, r]); continue; }
    // 轉到固定方位：n=1 時切 a-b，n=2 時 c-a 不切
    const [i, j, k] = n === 1 ? (ab ? [a, b, c] : bc ? [b, c, a] : [c, a, b]) : !ca ? [a, b, c] : !ab ? [b, c, a] : [c, a, b];
    const p = middle(i, j);
    if (n === 1) { stack.push([i, p, k], [p, j, k]); continue; }
    const q = middle(j, k);
    stack.push([p, j, q], [i, p, q], [i, q, k]);
  }
  const g = new THREE.BufferGeometry();
  for (const k of names) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k]!, 3));
  return g;
}
