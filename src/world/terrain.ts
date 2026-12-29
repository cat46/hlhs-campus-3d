import * as THREE from 'three';
import type { Point, Terrain } from '../data/campus.ts';

const { lerp, smoothstep, degToRad } = THREE.MathUtils;
export type Relief = (x: number, z: number) => number;

/** 綜合大樓西南側操場的低地。回傳區域座標（與綜合大樓相同）中，地面相對校園的高度（0 或負值） */
function localRelief({ drop, near: [[z0, hi0, lo0], [z1, hi1, lo1]], far, side, back }: Terrain): Relief {
  return (x, z) => {
    const t = smoothstep(z, z0, z1), face = back.at + (x - back.x) * back.slope;
    return -drop.value * (1 - smoothstep(x, lerp(lo0, lo1, t), lerp(hi0, hi1, t))) * smoothstep(x, far[0], far[1]) * (1 - smoothstep(z, side[0], side[1])) * smoothstep(z, face - back.inset[1], face - back.inset[0]);
  };
}

/** 同一片低地，改用場景座標（X 向東、Z 向南） */
export function worldRelief(t: Terrain): Relief {
  const f = localRelief(t), a = degToRad(t.heading), s = Math.sin(a), c = Math.cos(a), [e, n] = t.origin;
  return (x, z) => { const u = x - e, v = -z - n; return f(u * s + v * c, u * c - v * s); };
}

/** 把場景座標的起伏換成某棟建築的區域座標 */
export function localGround([e, n]: Point, heading: number, relief: Relief): Relief {
  const a = degToRad(heading), s = Math.sin(a), c = Math.cos(a);
  return (x, z) => relief(e + x * s + z * c, -(n + x * c - z * s));
}

/** 低地的外接圓，供判斷哪些邊需要細分 */
export function reach(t: Terrain) {
  const x = (t.far[0] + t.near[1][1]) / 2, z = (t.side[1] + t.back.at - 10) / 2, a = degToRad(t.heading);
  return { x: t.origin[0] + x * Math.sin(a) + z * Math.cos(a), z: -(t.origin[1] + x * Math.cos(a) - z * Math.sin(a)), r: Math.hypot(t.near[1][1] - t.far[0], t.side[1] - t.back.at + 10) / 2 };
}

/**
 * 讓平面圖形貼著地形起伏。先把起伏處的三角形切細再升降；
 * 要不要切只看邊的兩端，相鄰三角形判斷一致，不會產生裂縫。
 */
export function drape(geo: THREE.BufferGeometry, relief: Relief, around?: { x: number; z: number; r: number }) {
  const src = geo.index ? geo.toNonIndexed() : geo, names = Object.keys(src.attributes).filter((n) => n !== 'uv');
  type V = Record<string, number[]>;
  const out: Record<string, number[]> = Object.fromEntries(names.map((n) => [n, []]));
  const read = (i: number): V => Object.fromEntries(names.map((n) => { const a = src.getAttribute(n) as THREE.BufferAttribute; return [n, [a.getX(i), a.getY(i), a.getZ(i)]]; }));
  const middle = (a: V, b: V): V => Object.fromEntries(names.map((n) => [n, a[n]!.map((v, i) => (v + b[n]![i]!) / 2)]));
  const at = (v: V) => relief(v.position![0]!, v.position![2]!);
  const split = (a: V, b: V) => {
    const [ax, , az] = a.position as [number, number, number], [bx, , bz] = b.position as [number, number, number], len = Math.hypot(ax - bx, az - bz);
    if (len < (around ? 1 : 0.5)) return false;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (around && len > 8 + 2 * Math.max(0, Math.hypot(mx - around.x, mz - around.z) - around.r)) return true;
    if (!around && len > 4) return true;
    return Math.abs(relief(mx, mz) - (at(a) + at(b)) / 2) > (around ? 0.03 : 0.008);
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
