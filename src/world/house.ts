import * as THREE from 'three';
import { plinth, type Building, type HouseDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';
import { letters } from './sign.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });
type V3 = [u: number, y: number, z: number];

/**
 * 郭子究音樂文化館四館與故居的木造平房。
 * 區域座標：Z 負向為民權七街 1 巷側（正面）。四館格局相同，2、4 館左右相反（mirror）。
 * u 為「面向正面凸窗時由右往左」的方向：凸窗與玄關在 -u 側，廚房與後側廂房在 +u 側。
 */
export function buildHouse(b: Building, d: HouseDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const up = size('plinth'), base = -up - 0.4, Y = size('eaveHeight') - up, H = size('ridgeHeight') - up, P = Math.PI;
  const scale = size('length') / 13.4, m = d.mirror ? -1 : 1, home = d.part === 'home';
  const boards = home ? '#595a5d' : '#686461', lath = home ? '#696a6d' : '#7a7570';
  const materials = {
    ...palette(b.color), board: flat(boards), lath: flat(lath), stucco: flat('#e6e0cf'), wash: flat('#c3bfb6'), plaster: flat('#eceae4'), grey: flat('#bdbdb8'), wood: flat(home ? '#b3917a' : '#a68b78'), sash: flat('#8b6a65'), paper: flat('#dcdfd8', { roughness: 0.4 }),
    tile: rainable(flat('#77777a')), ridge: flat('#8b8b8c'), tin: flat('#b9aca5', { roughness: 0.6 }), door: flat('#96706b', { roughness: 0.7 }), sheet: flat('#c9d0cd', { roughness: 0.6 }), old: rainable(flat('#8f8d86')), fresh: rainable(flat('#c6c6c2')), red: flat('#b06a64', { roughness: 0.6 }), unit: flat('#e6e5df', { roughness: 0.6 }), rail: flat('#93796a'),
  };

  function make(fine: boolean) {
    const k = new Kit(materials), t = trim(k, fine, 3);
    const box = (mat: string, u0: number, y0: number, z0: number, u1: number, y1: number, z1: number, shade = 1) => k.box(mat, [m * u0, y0, z0], [m * u1, y1, z1], shade);
    /** 兩點之間的長條 */
    const beam = (mat: string, a: V3, c: V3, w: number, h: number, shade = 1) => {
      const p = new THREE.Vector3(m * a[0], a[1], a[2]), q = new THREE.Vector3(m * c[0], c[1], c[2]), len = p.distanceTo(q);
      if (len < 0.05) return;
      k.add(mat, new THREE.BoxGeometry(w, h, len).applyMatrix4(new THREE.Matrix4().lookAt(q, p, new THREE.Vector3(0, 1, 0))).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), shade);
    };
    /** 雨淋板：一道道實際突出的橫板緣 */
    const lapZ = (u0: number, u1: number, y0: number, y1: number, z: number, out: 1 | -1) => { if (fine) for (let y = y0 + 0.24; y < y1; y += 0.24) box('lath', u0, y - 0.035, z, u1, y, z + out * 0.035); };
    const lapU = (z0: number, z1: number, y0: number, y1: number, u: number, out: 1 | -1) => { if (fine) for (let y = y0 + 0.24; y < y1; y += 0.24) box('lath', u, y - 0.035, z0, u + out * 0.035, y, z1); };
    const winZ = (u: number, y: number, w: number, h: number, z: number, panes = 2, rows = 2, frame = 'sash', glass = 'paper') => t.window(m * u, y, w, h, z, glass, 0, panes, rows, frame);
    const winU = (z: number, y: number, w: number, h: number, u: number, panes = 2, rows = 2, frame = 'sash', glass = 'paper') => t.window(m * u, y, w, h, z, glass, P / 2, panes, rows, frame);
    /** 窗上方的薄板雨庇 */
    const awnZ = (u0: number, u1: number, z: number, out: 1 | -1, reach: number, y: number, mat = 'tin') => { for (const [a, c] of [[u0, u1]] as const) { const run = Math.hypot(reach, 0.32); k.add(mat, new THREE.BoxGeometry(c - a, 0.05, run).rotateX(out * Math.atan2(0.32, reach)).translate((m * (a + c)) / 2, y - 0.16, z + (out * reach) / 2)); } };
    const awnU = (z0: number, z1: number, u: number, out: 1 | -1, reach: number, y: number, mat = 'tin') => { const run = Math.hypot(reach, 0.32); k.add(mat, new THREE.BoxGeometry(run, 0.05, z1 - z0).rotateZ(-m * out * Math.atan2(0.32, reach)).translate(m * (u + (out * reach) / 2), y - 0.16, (z0 + z1) / 2)); };
    /** 屋面：由頂點扇形展開；axis 為瓦溝流向 */
    const roof = (pts: V3[], axis: 'u' | 'z', mat = 'tile', step = 0.42) => {
      const pos: number[] = [], area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p[2] * q[0] - q[2] * p[0]; }, 0) * m;
      const v = (area > 0 ? pts : [...pts].reverse()).map((p) => [m * p[0], p[1], p[2]] as V3), o = area > 0 ? v : [v[v.length - 1]!, ...v.slice(0, -1)], low = (p: V3): V3 => [p[0], p[1] - 0.16, p[2]];
      for (let i = 1; i < o.length - 1; i++) { pos.push(...o[0]!, ...o[i]!, ...o[i + 1]!); pos.push(...low(o[0]!), ...low(o[i + 1]!), ...low(o[i]!)); }
      o.forEach((p, i) => { const q = o[(i + 1) % o.length]!; pos.push(...p, ...low(p), ...low(q), ...p, ...low(q), ...q); });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      k.add(mat, g);
      if (!fine) return;
      const c = axis === 'u' ? 2 : 0, list = pts.map((p) => p[c]);
      for (let s = Math.min(...list) + step / 2; s < Math.max(...list); s += step) {
        const hit: V3[] = [];
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; if ((p[c] - s) * (q[c] - s) < 0) { const f = (s - p[c]) / (q[c] - p[c]); hit.push([0, 1, 2].map((j) => p[j]! + (q[j]! - p[j]!) * f) as V3); } });
        if (hit.length < 2) continue;
        hit.sort((x, y) => x[1] - y[1]);
        beam(mat, hit[0]!, hit[hit.length - 1]!, 0.13, 0.11, 0.9);
      }
    };
    const cap = (a: V3, c: V3) => beam('ridge', [a[0], a[1] + 0.08, a[2]], [c[0], c[1] + 0.08, c[2]], 0.26, 0.24);
    const knob = (p: V3) => { k.part('knob', 'ridge', () => new THREE.CylinderGeometry(0.2, 0.24, 0.32, 8).rotateX(P / 2), m * p[0], p[1] + 0.2, p[2]); };
    /** 沿 u 的三角或多邊形牆 */
    const plate = (mat: string, pts: [number, number][], z: number) => k.add(mat, t.slope((m > 0 ? pts : [...pts].reverse()).map(([u, y]) => [m * u, y]), 0.2).translate(0, 0, z));

    k.warp = new THREE.Matrix4().makeScale(scale, 1, scale);
    // ---- 牆身 ----
    const top = Y + 0.12, pitch = (H - Y) / 4.7, P1: V3 = [-2.6, H, -0.9], P2: V3 = [3, H, -0.9];
    const low = home ? 'grey' : 'wash';
    box(low, -6.75, base, -5.55, 6.75, 0, 3.75); box(low, 0.75, base, 3.7, 5.45, 0, 6.95);
    box('concrete', -7.3, base, -6.1, 7.3, -up + 0.08, 4.3); box('concrete', 0.3, base, 4.3, 6, -up + 0.08, 7.5);
    box('board', -6.7, 0, -5.5, 6.7, top, 3.7); box('board', 0.8, 0, 3.6, 5.4, top, 6.9);
    lapZ(-6.7, 6.7, 0, top, -5.5, -1); lapZ(-6.7, 0.8, 0, top, 3.7, 1); lapZ(5.4, 6.7, 0, top, 3.7, 1); lapU(-5.5, 3.7, 0, top, 6.7, 1); lapU(-5.5, 3.7, 0, top, -6.7, -1); lapU(3.7, 6.9, 0, top, 5.4, 1); lapU(3.7, 6.9, 0, top, 0.8, -1);
    // 簷下的灰泥帶
    if (!home) { box('stucco', 1.6, top - 0.62, -5.58, 6.78, top, -5.4); box('stucco', 6.6, top - 0.62, -5.58, 6.78, top, 3.78); box('stucco', 5.3, top - 0.62, 3.6, 5.48, top + 0.4, 6.9); }
    const at = (u: number, r: number) => H - Math.abs(u - r) * pitch - 0.14;
    plate(home ? 'board' : 'stucco', [[-6.7, top - 0.05], [2, top - 0.05], [2, at(2, -2.6)], [-2.6, H - 0.14], [-6.7, at(-6.7, -2.6)]], -5.42);
    plate('board', [[0.8, top - 0.05], [5.4, top - 0.05], [5.4, at(5.4, 3)], [3, H - 0.14], [0.8, at(0.8, 3)]], 6.8);
    for (const [z, out, r] of [[-5.52, -1, -2.6], [6.9, 1, 3]] as const) for (const s of [-0.26, 0.26]) { box('louver', r + s - 0.2, H - 1.3, z, r + s + 0.2, H - 0.72, z + out * 0.06); if (fine) for (let i = 0; i < 4; i++) box('wood', r + s - 0.2, H - 1.25 + i * 0.14, z, r + s + 0.2, H - 1.2 + i * 0.14, z + out * 0.09); }
    if (fine) for (let y = top + 0.2; y < H - 0.4; y += 0.24) { const w = (H - 0.2 - y) / pitch; box('lath', Math.max(0.8, 3 - w), y - 0.035, 6.9, Math.min(5.4, 3 + w), y, 6.935); }
    for (const z of [3.7, 6.9]) { k.sideWall('board', z === 3.7 ? 3.6 : 6.7, 6.9, top - 0.1, at(0.8, 3), m * 0.9, 0.2); break; }
    k.sideWall('board', 3.6, 6.9, top - 0.1, at(5.4, 3), m * 5.3, 0.2);

    // ---- 瓦屋頂：前後兩個山牆，另外兩角為斜脊 ----
    const G1: V3 = [-2.6, H, -6.6], G2: V3 = [3, H, 7.6];
    roof([P1, G1, [-7.3, Y, -6.6], [-7.3, Y, 4.3]], 'u');
    roof([P1, G1, [2.1, Y, -6.6], [2.1, Y, -6.1]], 'u');
    roof([P2, P1, [2.1, Y, -6.1], [7.3, Y, -6.1]], 'z');
    roof([P1, [-7.3, Y, 4.3], [0.8, Y, 4.3], [0.2, H - (2.8 / 4.7) * (H - Y), 2.2], P2], 'z');
    const drop = (3 / 4.3) * (H - Y), inner = (2.8 / 4.7) * (H - Y);
    roof([P2, [7.3, Y, -6.1], [7.3, Y, 4.6], [6, H - drop, 4.6], [6, H - drop, 7.6], G2], 'u');
    roof([P2, G2, [0.2, H - inner, 7.6], [0.2, H - inner, 2.2]], 'u');
    cap(P1, G1); cap(P2, G2); cap(P1, P2); cap(P1, [-7.3, Y, 4.3]); cap(P2, [7.3, Y, -6.1]);
    for (const p of [G1, G2, P1, P2, [-7.25, Y, 4.25], [7.25, Y, -6.05]] as V3[]) knob(p);
    for (const [a, c] of [[G1, [-7.3, Y, -6.6]], [G1, [2.1, Y, -6.6]], [G2, [6, H - drop, 7.6]], [G2, [0.2, H - inner, 7.6]]] as [V3, V3][]) { beam('beam', [a[0], a[1] - 0.2, a[2]], [c[0], c[1] - 0.2, c[2]], 0.09, 0.3); beam('ridge', [a[0], a[1] + 0.05, a[2]], [c[0], c[1] + 0.05, c[2]], 0.24, 0.16); }

    // ---- 正面轉角凸窗與玄關 ----
    const y0 = 0.72, y1 = 2.42;
    box('wood', -7, y0 - 0.12, -6.05, -3.7, y1 + 0.1, -5.5); box('wood', -7.25, y0 - 0.12, -5.9, -6.7, y1 + 0.1, -2.9);
    winZ(-5.3, y0, 3.1, y1 - y0, -6.07, 4, 4, home ? 'wood' : 'sash'); winU(-4.4, y0, 2.7, y1 - y0, -7.27, 4, 4, home ? 'wood' : 'sash');
    awnZ(-7.4, -3.5, -5.5, -1, 0.95, 2.78, home ? 'board' : 'tin'); awnU(-5.9, -0.4, -6.7, -1, 0.95, 2.78, home ? 'board' : 'tin');
    winZ(-2.95, 0.75, 0.5, 1.55, -5.56, 1, 2, 'wood');
    box('board', -7.15, 0.35, -2.3, -6.7, 2.55, -0.6); lapU(-2.3, -0.6, 0.35, 2.55, -7.15, -1);
    box('terrazzo', -2.3, base, -7, 1.2, -0.12, -5.5); box('terrazzo', -2.7, base, -7.4, 1.5, -up * 0.55, -5.5);
    box('stucco', -2.1, 0, -5.6, 1.1, 2.5, -5.5); box('wood', -1.5, -0.1, -5.68, 0.1, 2.3, -5.55); if (fine) { winZ(-1.15, 0, 0.62, 1.95, -5.7, 1, 3, 'wood', 'door'); winZ(-0.35, 0, 0.62, 1.95, -5.7, 1, 3, 'wood', 'door'); }
    box('board', 0.95, -0.15, -7, 1.2, 2.32, -5.5); lapU(-7, -5.5, 0, 2.3, 1.2, 1);
    box(low, -2.3, base, -7, -1.8, 0.75, -6.5); box('wood', -2.13, 0.75, -6.83, -1.97, 2.2, -6.67);
    box('board', -2.2, 2.12, -7, 1.2, 2.34, -6.75); if (fine) for (let i = 0; i < 5; i++) box('wood', 0.2 + i * 0.16, 0, -6.95, 0.26 + i * 0.16, 2.25, -6.88);
    roof([[-2.7, 3.02, -5.5], [-2.7, 2.28, -7.6], [1.75, 2.28, -7.6], [1.75, 3.02, -5.5]], 'z');
    cap([-2.7, 3, -5.5], [-2.7, 2.28, -7.6]); cap([1.75, 3, -5.5], [1.75, 2.28, -7.6]); knob([1.75, 2.28, -7.5]);

    // ---- 廚房凸出的方盒與側面 ----
    const kit = home ? 'plaster' : 'wash';
    box(kit, 3.9, 0.02, -6.3, 7.6, 1.35, -4.1); box('wood', 3.95, 1.35, -6.25, 7.55, 2.25, -4.15);
    for (const u of [4.1, 7.35]) box(kit, u - 0.1, base, -6.2, u + 0.1, 0.05, -6);
    box(kit, 6.7, base, -4.3, 7.5, 0.05, -4.12);
    winZ(4.85, 1.42, 1.65, 0.76, -6.27, 2, 3); winZ(6.65, 1.42, 1.65, 0.76, -6.27, 2, 3); winU(-5.2, 1.42, 1.9, 0.76, 7.57, 2, 3);
    awnZ(1.8, 7.9, -5.5, -1, 1.15, 2.75); awnU(-6.6, -0.1, 6.7, 1, 1.25, 2.75);
    winZ(2.6, 0.75, 1.9, 1.3, -5.56, 4, 3, 'wood');
    box('terrazzo', 6.7, base, -4, 7.5, -up * 0.5, -2.2); for (const z of [-3.45, -2.65]) { box('door', 6.7, -0.05, z - 0.37, 6.79, 1.95, z + 0.37); if (fine) winU(z, 1.05, 0.55, 0.75, 6.8, 2, 2); }
    winU(-1.75, 1.2, 0.85, 0.8, 6.76, 2, 3, 'wood'); winU(-0.45, 0.55, 1.6, 1.65, 6.76, 4, 4, 'wood');
    awnU(0.3, 3.6, 6.7, 1, 0.55, 2.5, 'board'); box('red', 6.7, 0.15, 1.6, 6.78, 2, 2.25);
    for (const z of [1, 2.9]) { box('paper', 6.7, 1.35, z - 0.45, 6.74, 2, z + 0.45); if (fine) for (let i = 0; i <= 7; i++) box('wood', 6.7, 1.3, z - 0.45 + i * 0.12, 6.79, 2.05, z - 0.4 + i * 0.12); }

    // ---- 後側：廂房凸窗、簷廊與後門 ----
    const shut = d.shutters;
    box('wood', 1.55, 0.55, 6.9, 4.65, 2.5, 7.45);
    if (shut) { for (let i = 0; i < 4; i++) if (i !== 1) box('wood', 1.6 + i * 0.75, 0.68, 7.45, 2.31 + i * 0.75, 2.38, 7.51, 1.08); winZ(2.72, 0.68, 0.7, 1.7, 7.47, 1, 3, 'wood'); } else winZ(3.1, 0.68, 2.9, 1.7, 7.47, 4, 4);
    awnZ(1.25, 4.95, 6.9, 1, 0.95, 2.95);
    box('beam', -6.5, 0.05, 3.7, 0.7, 2.62, 3.82);
    if (shut) { box('wood', -6.3, 0.1, 3.8, 0.55, 1.95, 3.88, 0.62); for (let i = 0; i < 4; i++) winZ(-5.45 + i * 1.72, 2.05, 1.6, 0.45, 3.86, 3, 1); }
    else for (let i = 0; i < 4; i++) i === 1 ? box('wood', -4.6, 0.1, 3.8, -2.95, 2.4, 3.88) : winZ(-5.45 + i * 1.72, 0.1, 1.6, 2.3, 3.86, 3, 5, 'sash', i % 2 ? 'paper' : 'glass');
    awnZ(-7.2, 0.8, 3.7, 1, 1.25, 2.85);
    box('terrazzo', -7.8, base, 2.1, -6.7, -0.1, 3.4); box('terrazzo', -7.6, base, 1.5, -6.7, -up * 0.6, 2.1); box('door', -6.8, 0, 2.35, -6.7, 1.95, 3.15); awnU(1.8, 3.9, -6.7, -1, 1.2, 2.7, 'board');
    if (fine) for (const [u, z] of [[-4.6, -5.8], [2.4, 7.2], [-7.1, 0.8]] as const) k.part('ac', 'unit', () => new THREE.BoxGeometry(0.85, 0.65, 0.34).translate(0, 0.33, 0), m * u, -up + 0.1, z, Math.abs(u) > 7 ? P / 2 : 0);

    if (d.part === 'one') {
      // 後側木棧平台與坡道
      box('wood', -6.2, -0.16, 3.9, 0.2, -0.04, 6.4, 0.85); for (let u = -6; u < 0.2; u += 1.6) for (const z of [4.1, 6.2]) box('wood', u - 0.07, base, z - 0.07, u + 0.07, -0.1, z + 0.07, 0.7);
      t.rail(m * -4.6, 6.35, m * 0.15, 6.35, -0.05); t.rail(m * 0.15, 4, m * 0.15, 6.35, -0.05);
      beam('wood', [-5.4, -0.1, 6.4], [-5.4, -up + 0.12, 11.4], 1.5, 0.1, 0.85); for (const u of [-6.15, -4.65]) t.rail(m * u, 11.4, m * u, 6.35, -up + 0.1, -0.05); t.rail(m * -6.15, 4, m * -6.15, 6.35, -0.05);
    }
    k.warp = undefined;
    // ---- 旁邊的附屬建物（區域座標 x、z） ----
    const T = -up;
    /** 雙坡小屋；ridge 為屋脊方向 */
    const hut = (mat: string, x0: number, x1: number, z0: number, z1: number, h: number, peak: number, ridge: 'x' | 'z') => {
      k.box(mat, [x0, base, z0], [x1, T + h, z1]);
      const a = ridge === 'x' ? [z0, z1] : [x0, x1], w = (a[1]! - a[0]!) / 2, mid = (a[0]! + a[1]!) / 2, o = 0.35, len = (ridge === 'x' ? x1 - x0 : z1 - z0), run = Math.hypot(w + o, peak - h), tilt = Math.atan2(peak - h, w + o);
      const tri = t.slope([[-w, 0], [w, 0], [0, peak - h - 0.1]], len);
      k.add('sheet', (ridge === 'x' ? tri.rotateY(P / 2) : tri).translate((x0 + x1) / 2, T + h, (z0 + z1) / 2), 0.95);
      for (const s of [-1, 1]) {
        const g = new THREE.BoxGeometry(run, 0.08, len + 0.6).rotateZ(-s * tilt).translate(s * (w + o) / 2, (peak + h) / 2, 0);
        k.add('sheet', (ridge === 'x' ? g.rotateY(P / 2) : g).translate(ridge === 'x' ? (x0 + x1) / 2 : mid, T, ridge === 'x' ? mid : (z0 + z1) / 2));
      }
    };
    if (d.part === 'two') {
      hut('plaster', -12.2, -8.1, -4.6, 1.9, 2.75, 3.6, 'x');
      k.box('glass', [-11.6, T + 0.1, -4.66], [-9.6, T + 2.5, -4.6]); k.box('white', [-9.5, T + 0.1, -4.68], [-8.5, T + 2.45, -4.6]); k.box('beam', [-11.75, T + 2.5, -4.7], [-8.4, T + 2.62, -4.6]);
      k.box('plaster', [7.8, base, -1], [10.8, T + 2.7, 5.2]); k.box('roof', [7.6, T + 2.7, -1.3], [11, T + 2.85, 5.4]); t.window(9.3, T + 1.1, 1.4, 0.9, -1.02, 'dark', 0, 2, 1);
      for (const x of [8.4, 12]) for (const z of [5.6, 10.8]) k.box('concrete', [x - 0.15, base, z - 0.15], [x + 0.15, T + 2.5, z + 0.15]);
      k.box('concrete', [8.1, T + 2.5, 5.4], [12.3, T + 2.7, 11.1], 0.95); k.box('concrete', [8.3, base, 10.7], [12.1, T + 2.5, 10.9], 0.9);
    }
    if (d.part === 'four') {
      hut('grey', 8.3, 13.4, -1.5, 5.4, 2.9, 3.8, 'z');
      t.window(11.8, T + 1.1, 1.3, 0.85, -1.53, 'glass', 0, 2, 2); k.box('wood', [9.3, T + 0.05, -1.56], [10.4, T + 2.1, -1.5]);
      k.box('grey', [9.4, base, 7.4], [14, T + 2.6, 14]); k.box('roof', [9.1, T + 2.6, 7.1], [14.3, T + 2.75, 14.3]);
      t.window(9.38, T + 1, 1.5, 1.1, 12.2, 'dark', P / 2, 3, 2); k.box('curtain', [9.33, T + 0.05, 9.1], [9.4, T + 2.1, 10.2]);
    }
    if (home) {
      // 東北側白牆平房與兩者之間的棚架
      k.box('plaster', [-9.6, base, 0.4], [-5.7, T + 2.9, 8]); k.box('beam', [-9.8, T + 2.9, 0.2], [-5.5, T + 3.1, 8.2]);
      t.window(-7.7, T + 0.75, 2.4, 1.35, 8.03, 'dark', 0, 4, 1); k.box('wood', [-6.4, T + 0.1, 8], [-5.75, T + 2.1, 8.06], 0.7); k.box('wood', [-7.4, T + 0.1, 0.34], [-6.4, T + 2.1, 0.4], 0.6);
      k.add('board', t.slope([[-9.8, T + 2.35], [-5.4, T + 2.75], [-5.4, T + 2.85], [-9.8, T + 2.45]], 4.4).translate(0, 0, -1.7)); for (const z of [-3.7, 0]) k.box('steel', [-9.6, base, z - 0.05], [-9.5, T + 2.4, z + 0.05]);
      k.box('wood', [-5.2, base, 3.2], [0.4, T + 0.42, 4.2]);
      k.box('stone', [-4.2, T, 7.2], [-4, T + 0.7, 7.4]); k.part('table', 'stone', () => new THREE.CylinderGeometry(0.8, 0.8, 0.14, 16), -4.1, T + 0.77, 7.3);
      if (fine) for (let i = 0; i < 4; i++) k.part('stool', 'stone', () => new THREE.CylinderGeometry(0.24, 0.27, 0.42, 10).translate(0, 0.21, 0), -4.1 + 1.25 * Math.cos(i * 1.57 + 0.5), T, 7.3 + 1.25 * Math.sin(i * 1.57 + 0.5));
    }
    // ---- 圍牆與門 ----
    for (const w of d.walls ?? []) {
      const [x0, x1] = [Math.min(w.from[0], w.to[0]), Math.max(w.from[0], w.to[0])], [z0, z1] = [Math.min(w.from[1], w.to[1]), Math.max(w.from[1], w.to[1])], h = w.height, along = x1 - x0 > z1 - z0, q = 0.1;
      if (w.kind === 'gate') {
        if (along) { k.box('red', [x0, T + 0.12, z0 - 0.04], [x1, T + h, z0 + 0.04]); for (let x = x0 + 0.06; x < x1; x += 0.24) if (fine) k.box('red', [x, T + 0.15, z0 - 0.07], [x + 0.05, T + h, z0 + 0.07], 0.85); }
        for (const x of [x0 - 0.17, x1 + 0.17]) k.box('old', [x - 0.18, base - 0.4, z0 - 0.18], [x + 0.18, T + h + 0.12, z0 + 0.18]);
        continue;
      }
      if (w.kind === 'lattice') { for (let i = 0; i < 6; i++) { k.box('wood', [x0, T + 0.15 + i * 0.28, z0 - 0.04], [x1, T + 0.27 + i * 0.28, z0 + 0.04]); } for (let x = x0 + 0.1; x < x1; x += 0.45) k.box('wood', [x, T + 0.1, z0 - 0.02], [x + 0.08, T + 1.75, z0 + 0.06]); continue; }
      const mat = w.kind === 'new' ? 'fresh' : 'old';
      k.box(mat, [x0 - (along ? 0 : q), base - 0.4, z0 - (along ? q : 0)], [x1 + (along ? 0 : q), T + h, z1 + (along ? q : 0)]);
      if (w.kind === 'old') k.box(mat, [x0 - (along ? 0 : q + 0.05), T + h, z0 - (along ? q + 0.05 : 0)], [x1 + (along ? 0 : q + 0.05), T + h + 0.1, z1 + (along ? q + 0.05 : 0)], 0.85);
    }
    const g = k.build(b.id);
    for (const s of d.signs ?? []) { const n = letters(s.text, s.size, s.size * 1.12, false, s.ink, s.ground); n.position.set(s.at[0], s.at[2] - up, s.at[1]); n.rotation.y = s.front ? P : 0; n.userData.id = b.id; g.add(n); }
    return g;
  }

  const lod = new THREE.LOD(), far = make(false);
  lod.addLevel(make(true), 0);
  lod.addLevel(far, 90, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = P2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
const P2 = Math.PI / 2;
