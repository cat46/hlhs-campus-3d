import * as THREE from 'three';
import type { Building, ComplexDetail, Point } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit, type Hole } from './kit.ts';
import { offset, prism } from './shapes.ts';
import { letters } from './sign.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, vertexColors: true, ...extra });
const BROWN = '#a3847b';

/**
 * 綜合大樓。區域座標：X 正向為東北（正面、草坪側），負向為西南（操場側，地面較低）；
 * Z 正向為東南（坡道與往忠孝樓的空橋），負向為西北（往科學樓的空橋）。y=0 是 1 樓地板。
 * 四角方塔夾著主體，前後各有一道 4 樓外挑的弧形量體。尺寸皆為照片與地圖推估。
 */
export function buildComplex(b: Building, d: ComplexDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), up = size('plinth'), low = -up - size('lowerGround'), base = low - 0.9;
  const W = size('depth') / 2, H = size('length') / 2, tw = size('towerWidth'), tz = H - tw, tx = 8;
  const face = W - size('towerReach'), side = H - 1.45, top = 5 * F + size('topHeight'), high = top + size('towerRise'), cut = 1, cutTop = 4 * F + 1.2;
  /** 每層窗頂的深色橫帶 */
  const bands = [0, 1, 2, 3, 4].map((f) => (f + 1) * F - 0.6), sill = (y: number) => y - 1.62;
  const materials = {
    ...palette(b.color), tile: flat('#d9cdc8'), clay: flat('#c8ada5'), band: flat('#9b7f78'), line: flat('#efe9e5'), cap: flat(BROWN), bronze: flat('#6f665b', { roughness: 0.6 }), cream: flat('#e6dcc6'),
    awning: flat('#5f8b74', { roughness: 0.6 }), rail: flat('#8d7f72', { roughness: 0.5, metalness: 0.25 }), paver: rainable(flat('#c4a096')), riser: rainable(flat('#ddd0b4')), pebble: rainable(flat('#cbbfae')), kerbTile: flat('#d3b3a6'), stainless: flat('#c3bfb4', { roughness: 0.4, metalness: 0.3 }),
    skylight: flat('#dfe6c4', { transparent: true, opacity: 0.72, roughness: 0.4, side: THREE.DoubleSide }),
  };
  const poly = (pts: Point[], y0: number, y1: number) => prism(pts.map(([x, z]): Point => [x, -z]), y0, y1);

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, rail, slope, solarBed } = trim(k, fine, F);
    const deep = 0.5;
    /** 開口：中心、底、寬、高、直分格、橫分格、材質 */
    type Win = [at: number, y: number, w: number, h: number, panes: number, rows: number, mat?: string];
    /** 一整面牆：兩種磚色、橫帶遇到窗就斷開。axis 是牆面法線方向，s 為正負側 */
    const elevation = (axis: 'x' | 'z', s: number, at: number, a: number, b: number, y1: number, list: Win[], gaps: [number, number][] = []) => {
      const holes = list.map(([c, y, w, h]): Hole => ({ x: c - w / 2, y, w, h })), split = bands[0]!;
      const put = (m: string, y0: number, y2: number) => {
        const inside = holes.filter((h) => h.y >= y0 && h.y + h.h <= y2);
        if (axis === 'x') k.sideWall(m, a, b, y0, y2, s * (at - deep / 2), deep, inside); else k.wall(m, a, b, y0, y2, s * (at - deep / 2), deep, inside);
      };
      put('clay', base, split);
      put('tile', split, y1);
      const strip = (m: string, y: number, t: number, out = 0.035) => {
        const busy = [...holes.filter((h) => h.y < y + t && h.y + h.h > y).map((h): [number, number] => [h.x, h.x + h.w]), ...gaps].sort((p, q) => p[0] - q[0]);
        let from = a;
        const seg = (u: number, v: number) => { if (v - u > 0.05) k.box(m, axis === 'x' ? [s * at, y, u] : [u, y, s * at], axis === 'x' ? [s * (at + out), y + t, v] : [v, y + t, s * (at + out)]); };
        for (const [u, v] of busy) { seg(from, u); from = Math.max(from, v); }
        seg(from, b);
      };
      for (const y of bands) if (y < y1) { strip('band', y, 0.2, 0.06); if (y > split) strip('line', sill(y) - 0.09, 0.07); }
      if (fine) for (let y = split - 0.6; y > low; y -= 0.6) strip('band', y, 0.13);
      list.forEach(([c, y, w, h, p, r, m], i) => {
        const g = m ?? (i % 4 === 2 ? 'curtain' : 'glass'), v = s * (at - deep + 0.12);
        if (g === 'blind') { const e = s * (at - deep); if (axis === 'x') k.box('tile', [e, y, c - w / 2], [e + s * 0.1, y + h, c + w / 2], 0.86); else k.box(y < split - 1 ? 'clay' : 'tile', [c - w / 2, y, e], [c + w / 2, y + h, e + s * 0.1], 0.86); return; }
        window(axis === 'x' ? v : c, y, w, h, axis === 'x' ? c : v, g, axis === 'x' ? (s * P) / 2 : s > 0 ? 0 : P, p, r, 'bronze');
      });
    };
    const slot = (f: number, at: number, mat?: string): Win => [at, sill(bands[f]!), 0.6, 1.6, 1, mat ? 1 : 2, mat];

    // ---- 正面與操場側 ----
    const squares = [-2, -1, 0, 1, 2].map((n): Win => [n * 1.8, bands[4]! + 0.75, 0.7, 0.7, 1, 1]);
    const wide = (f: number, list: [number, number][]): Win[] => list.map(([c, w]) => [c, sill(bands[f]!), w, 1.6, Math.round(w / 0.75), 2]);
    const ends = tz + 0.05;
    elevation('x', 1, face, -ends, ends, top, [
      ...[4.1, 5.4, 8, 9.3].flatMap((z): Win[] => [[-z, 1.05, 0.6, 1.9, 1, 2, 'dark'], [z, 1.05, 0.6, 1.9, 1, 2, 'dark']]), [0, 0.02, 5.1, 2.9, 8, 5, 'dark'],
      ...wide(1, [[-8.4, 3], [-4.75, 3], [0, 4.7], [4.75, 3], [8.4, 3]]), ...wide(2, [[-8.4, 3], [-4.75, 3], [0, 4.7], [4.75, 3], [8.4, 3]]), ...squares], []);
    elevation('x', -1, face, -ends, ends, top, [
      [-5.2, low + 0.7, 1.1, 1.2, 2, 1, 'dark'], [5.6, low + 0.55, 6.4, 1.4, 16, 2, 'dark'], [-7.3, 0.95, 4.6, 1.9, 14, 2, 'dark'], [-1.4, 0.95, 5, 1.9, 15, 2, 'dark'], [5.7, 0.95, 7.2, 1.9, 21, 2, 'dark'],
      ...wide(1, [[-8.5, 2.6], [-5, 2.6], [4.2, 3.2], [8.4, 2.8]]), ...[-2.6, -1.3, 0, 1.3].map((z) => slot(1, z)), ...wide(2, [[-8.5, 2.6], [-0.8, 4.4], [8.4, 2.8]]), ...squares]);

    // ---- 兩端立面：深窄窗、盲窗與空橋出入口 ----
    const xs = [-7.3, -6.05, -4.7, -3.3], rows = [2, 3, 4];
    elevation('z', 1, side, -tx - 0.05, tx + 0.05, top, [
      ...[1, ...rows].flatMap((f): Win[] => [...xs.map((x) => slot(f, x)), slot(f, 1.9, 'blind'), slot(f, 3.1, 'blind'), slot(f, 5.4), slot(f, 6.8)]),
      ...rows.flatMap((f) => [slot(f, -2.2), ...wide(f, [[-0.3, 2.1]])]), [-0.5, F + 0.02, 2.4, 2.4, 3, 2, 'curtain'],
      ...xs.slice(0, 3).map((x): Win => [x, 1, 0.6, 1.9, 1, 2]), [-2.7, 1, 0.6, 1.9, 1, 2], [-0.8, 0.02, 2, 2.7, 2, 2, 'dark'], [2.2, 1, 0.6, 1.9, 1, 1, 'blind'], [3.3, 1, 0.6, 1.9, 1, 1, 'blind'], [5.4, 1, 0.6, 1.9, 1, 2, 'dark'], [6.8, 1, 0.6, 1.9, 1, 2, 'dark'],
      [-7.2, low + 0.8, 0.7, 1.2, 1, 1, 'dark'], [-5.9, low + 0.8, 0.7, 1.2, 1, 1, 'dark'],
    ]);
    elevation('z', -1, side, -tx - 0.05, tx + 0.05, top, [
      ...[7.4, 6.15, 4.6, 3.25].map((x) => slot(2, x)), ...wide(2, [[1.2, 2.1]]), ...[-0.9, -2.5, -5.7, -7.3].flatMap((x) => [slot(2, x, 'blind'), slot(1, x)]),
      ...[7.4, 6.15, 4.6, 3.25].map((x) => slot(1, x)), [1.35, F + 0.02, 2, 2.4, 2, 3, 'dark'],
      [6.2, 0.02, 2.2, 2.6, 2, 3, 'dark'], ...[-0.9, -2.5, -4].map((x): Win => [x, 1, 0.6, 1.9, 1, 3, 'dark']), [-5.8, 1, 0.8, 1.9, 1, 1, 'dark'], [-7.2, 1, 0.8, 1.9, 1, 1, 'dark'],
      [-6, low + 0.75, 0.75, 1.2, 1, 3, 'dark'], [-7.35, low + 0.75, 0.75, 1.2, 1, 3, 'dark'],
    ]);
    // 樓板與屋面
    k.box('concrete', [-face + 0.3, top - 0.9, -side + 0.3], [face - 0.3, top - 0.7, side - 0.3]);
    k.box('dark', [-face + deep, base, -side + deep], [face - deep, top - 1, side - deep], 0.7);
    for (const s of [-1, 1]) {
      k.box('cap', [s * (face - deep - 0.05), top, -ends], [s * (face + 0.08), top + 0.3, ends]);
      k.box('cap', [-tx, top, s * (side - deep - 0.05)], [tx, top + 0.3, s * (side + 0.08)]);
    }

    // ---- 屋頂：樓梯間、水塔與太陽能板（依空拍圖示意） ----
    solarBed(-7, 7, -10, -2.6, top + 2, top + 2.5, top - 0.7);
    solarBed(-7, 7, -2.5, 3.2, top + 2.5, top + 1.9, top - 0.7);
    solarBed(3, 9, 5, 10, top + 1.3, top + 0.9, top - 0.7);
    k.box('tile', [-7, top - 0.7, 4.4], [2.4, top + 1.6, 12]);
    k.box('tile', [-5, top - 0.7, -14.5], [5, top + 2, -10.8]);
    for (const [x, m] of [[5, 'curtain'], [7.6, 'dark']] as const) k.part(`tank${m}`, m, () => new THREE.CylinderGeometry(1, 1, 2, 18), x, top + 0.5, 12.4);

    // ---- 四角方塔：外角切斜面裝玻璃，頂段維持方正 ----
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = (x: number, z: number): Point => [sx * x, sz * z];
      const plan = [p(tx, tz), p(W, tz), p(W, H - cut), p(W - cut, H), p(tx, H)], full = [p(tx, tz), p(W, tz), p(W, H), p(tx, H)];
      const at = (y: number) => (y < cutTop ? plan : full), split = bands[0]!;
      k.add('clay', poly(plan, base, split));
      k.add('tile', poly(plan, split, cutTop));
      k.add('tile', poly(full, cutTop, high), (_x, y) => (y < cutTop + 0.02 ? 0.72 : 1));
      k.add('cap', poly(offset(full, 0.08), high, high + 0.35));
      k.add('concrete', poly(offset(full, -0.35), high + 0.3, high + 0.37));
      for (const y of [...bands, bands[4]! + F]) {
        if (y < high) k.add('band', poly(offset(at(y), 0.06), y, y + 0.2));
        if (y > split) k.add('line', poly(offset(at(sill(y)), 0.035), sill(y) - 0.09, sill(y) - 0.02));
      }
      if (fine) for (let y = split - 0.6; y > (sx > 0 && sz > 0 ? -up : low); y -= 0.6) k.add('band', poly(offset(plan, 0.035), y, y + 0.13));
      // 斜角玻璃
      const n = sx < 0 ? 10 : 9, step = 1.75, off = 0.03 / Math.SQRT2;
      for (let i = 0; i < n; i++) window(sx * (W - cut / 2 + off), cutTop - step * (i + 1), 1.3, step, sz * (H - cut / 2 + off), i % 2 ? 'glass' : 'curtain', Math.atan2(sx, sz), 1, 1, 'bronze');
      // 直立玻璃管
      const cx = sx * W, cz = sz * (tz + 1.5), y0 = sx > 0 ? -0.3 : low + 0.6, y1 = 4 * F + 2.8;
      k.part(`tube${sx}`, 'glass', () => new THREE.CylinderGeometry(0.5, 0.5, y1 - y0, 20).translate(0, (y0 + y1) / 2, 0), cx, 0, cz);
      k.part('tubeCap', 'cap', () => new THREE.CylinderGeometry(0.68, 0.68, 0.4, 20), cx, y1 + 0.2, cz);
      k.part('tubeFoot', 'cap', () => new THREE.CylinderGeometry(0.68, 0.68, 0.3, 20), cx, y0 - 0.15, cz);
      for (let f = sx > 0 ? 1 : 0; f < 5; f++) k.part('tubeFloor', 'curtain', () => new THREE.CylinderGeometry(0.52, 0.52, 0.55, 20), cx, f * F - 0.1, cz);
      if (fine) for (let y = y0 + 1.1; y < y1 - 0.3; y += 1.1) k.part('tubeRing', 'bronze', () => new THREE.CylinderGeometry(0.54, 0.54, 0.06, 20), cx, y, cz);
    }

    // ---- 4 樓外挑：平直段加弧形窗帶，上方是 5 樓露台 ----
    const y0 = 3 * F - 0.35, deck = 4 * F, wall = deck + 0.55, out = face + size('boxReach'), bow = size('bowReach'), half = 7, g0 = 3 * F + 0.75, g1 = bands[3]! - 0.08;
    const curve = (e: number, n = 18): Point[] => Array.from({ length: n + 1 }, (_, i): Point => { const t = (2 * i) / n - 1; return [out + 0.35 + bow * (1 - t * t) + e, t * (half + e)]; });
    for (const s of [-1, 1]) {
      const flip = (pts: Point[]) => pts.map(([x, z]): Point => [s * x, z]), body = (e: number, inner = face): Point[] => flip([[inner, -half - e], ...curve(e), [inner, half + e]]);
      k.box('tile', [s * face, y0, -ends], [s * out, y0 + 0.3, ends], (_x, y) => (y < y0 + 0.05 ? 0.74 : 1));
      k.box('concrete', [s * face, deck - 0.25, -ends], [s * (out - 0.1), deck, ends]);
      for (const z of [-1, 1]) {
        const a = Math.min(z * half, z * ends), c = Math.max(z * half, z * ends), holes = [7.75, 9.15].map((q): Hole => ({ x: z * q - 0.4, y: 3 * F + 1.35, w: 0.8, h: 1.75 }));
        k.sideWall('tile', a, c, y0 + 0.25, wall, s * (out - 0.15), 0.3, holes);
        for (const h of holes) window(s * (out - 0.2), h.y, 0.8, 1.75, h.x + 0.4, 'glass', (s * P) / 2, 1, 2, 'bronze');
        k.box('band', [s * out, bands[3]!, a], [s * (out + 0.05), bands[3]! + 0.2, c]);
        k.box('cap', [s * (out - 0.35), wall, a], [s * (out + 0.06), wall + 0.18, c]);
      }
      k.add('tile', poly(body(0), y0 - 0.05, g0), (_x, y) => (y < y0 ? 0.74 : 1));
      k.add('glass', poly(body(-0.14), g0, g1));
      k.add('tile', poly(body(0, out - 0.4), g1, wall), (_x, y) => (y < g1 + 0.02 ? 0.8 : 1));
      k.add('band', poly(body(0.05, out), g1 + 0.12, g1 + 0.3));
      k.add('cap', poly(body(0.06, out - 0.35), wall, wall + 0.2));
      const line = flip(curve(-0.08, 14));
      line.forEach(([x, z], i) => {
        k.box('bronze', [x - 0.05, g0, z - 0.05], [x + 0.05, g1, z + 0.05]);
        const q = line[i + 1];
        if (!q) return;
        const len = Math.hypot(q[0] - x, q[1] - z), turn = -Math.atan2(q[1] - z, q[0] - x);
        for (const y of [g0 + 0.04, g0 + 1.55, g1 - 0.04]) k.add('bronze', new THREE.BoxGeometry(len, 0.08, 0.1).rotateY(turn).translate((x + q[0]) / 2, y, (z + q[1]) / 2));
      });
      const top2 = flip(curve(-0.3, 10));
      top2.forEach((p, i) => { const q = top2[i + 1]; if (q) rail(p[0], p[1], q[0], q[1], wall - 0.45); });
      for (const z of [-6, -2, 2, 6]) k.add('concrete', slope([[face - 0.1, y0 - 0.9], [out + 0.9, y0 - 0.25], [out + 0.9, y0 + 0.05], [face - 0.1, y0 + 0.05]], 0.45).rotateY(s > 0 ? 0 : P).translate(0, 0, z), 0.85);
    }

    // ---- 大門：圓柱雨庇、山形窗飾、台階 ----
    const cx = face + size('porchReach');
    k.box('cap', [face, 3.05, -3.75], [cx, 4.45, 3.75], (_x, y) => (y < 3.1 ? 0.72 : 1));
    k.box('band', [face, 4.45, -3.85], [cx + 0.1, 4.62, 3.85]);
    for (const z of [-3.15, 3.15]) k.part('porchColumn', 'cream', () => new THREE.CylinderGeometry(0.42, 0.42, 3.1 + up, 24).translate(0, (3.1 - up) / 2, 0), cx - 0.55, 0, z);
    for (const s of [-1, 1]) k.add('cap', new THREE.BoxGeometry(0.14, 0.14, 1.75).rotateX(s * 0.62).translate(face + 0.5, 5.12, s * 0.68));
    k.box('cap', [face + 0.43, 4.6, -0.07], [face + 0.57, 5.5, 0.07]);
    for (let i = 0; i < 4; i++) k.box('concrete', [face, base, -4.1], [cx + 0.1 + 0.34 * i, -(up * i) / 4, 4.1]);

    // ---- 西北側：往科學樓的空橋、綠色遮雨棚、半圓階梯 ----
    const [n0, n1] = d.northBridge, end = -d.northEnd, zb = (side - 0.05) * -1;
    k.box('tile', [n0, F - 0.75, end], [n1, F - 0.02, zb], (_x, y) => (y < F - 0.7 ? 0.76 : 1));
    k.box('paver', [n0 + 0.2, F - 0.05, end], [n1 - 0.2, F, zb]);
    for (const x of [n0 + 0.1, n1 - 0.1]) rail(x, zb, x, end, F);
    for (const z of [end + 1.5, zb - 1.7]) for (const x of [n0 + 0.35, n1 - 0.35]) k.box('tile', [x - 0.33, base, z - 0.33], [x + 0.33, F - 0.7, z + 0.33], (_x, y) => (y > F - 0.8 ? 0.8 : 1));
    const awning = (x: number, y: number, w: number) => k.part(`awning${w}`, 'awning', () => {
      const s = new THREE.Shape([new THREE.Vector2(0, 0)]);
      s.absarc(0, -0.55, 0.95, P / 2, 0.18, true);
      s.lineTo(0.88, -0.42);
      s.absarc(0, -0.55, 0.88, 0.18, P / 2, false);
      return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -w / 2).rotateY(P / 2);
    }, x, y, zb - 0.02);
    awning(1.35, F + 2.75, 2.8);
    awning(6.2, 3, 3);
    for (let i = 1; i < 4; i++) k.box('concrete', [4.6, base, -side - 0.4 - 0.35 * i], [7.8, -(up * (i - 1)) / 3 - 0.02, zb]);
    // 半圓階梯朝操場側下降，靠建築一側是直梯
    const sa = -side - 2.1, mid = (end + sa) / 2, hz = (sa - end) / 2, tiers = 6, rise = (low + up) / tiers;
    for (let i = 0; i < tiers; i++) {
      const y = -up + rise * i + 0.03, edge = (e: number): Point[] => Array.from({ length: 13 }, (_, j): Point => { const t = j / 6 - 1; return [-0.4 - i * 0.85 + 1.1 * (1 - t * t) - e, mid - hz * t]; });
      k.add('paver', poly([[2.2, sa], ...edge(0), [2.2, end]], base, y));
      k.add('riser', poly([...edge(0.05), ...edge(-0.3).reverse()], y - 0.36, y + 0.01));
    }
    for (let i = 0; i < 13; i++) k.box('clay', [0.6 - 0.32 * (i + 1), base, sa + 0.05], [0.6 - 0.32 * i, -up + ((low + up) * (i + 1)) / 14, zb]);
    k.box('clay', [0.6, base, sa], [2.2, -up + 0.03, zb]);
    rail(0.6, sa, -3.6, sa, -up, low + 0.2);
    rail(1.5, sa, 1.5, end + 0.2, -up);

    // ---- 東南側：坡道、2 樓露台與往忠孝樓的空橋 ----
    const [t0, t1, z1] = d.terrace, zt = side - 0.05, [bx, bz, by] = d.southEnd;
    k.box('tile', [t0, F - 0.75, zt], [t1, F - 0.02, z1], (_x, y) => (y < F - 0.7 ? 0.74 : 1));
    k.box('paver', [t0 + 0.15, F - 0.06, zt], [t1 - 0.15, F, z1 - 0.15]);
    for (const x of [t0 + 0.32, 0.7, 8, t1 - 0.35]) k.box('tile', [x - 0.3, base, z1 - 0.62], [x + 0.3, F - 0.7, z1 - 0.02], (_x, y) => (y > F - 0.8 ? 0.8 : 1));
    rail(t0 + 0.08, zt, t0 + 0.08, z1 - 0.08, F);
    // 空橋由露台東端斜向忠孝樓 2 樓走廊
    const from: Point = [t1 - 0.6, z1 - 1.9], dx = bx - from[0], dz = bz - from[1], run = Math.hypot(dx, dz), ux = dx / run, uz = dz / run, hw = d.southWidth / 2, sky = -Math.atan2(dz, dx);
    const spot = (s: number, v: number): Point => [from[0] + ux * s - uz * v, from[1] + uz * s + ux * v], tilt = Math.atan2(by - F, run);
    rail(t0 + 0.08, z1 - 0.08, 11.2, z1 - 0.08, F);
    for (const [m, t, w, y] of [['tile', 0.7, 2 * hw, -0.39], ['pebble', 0.05, 2 * hw - 0.3, -0.03]] as const) k.add(m, new THREE.BoxGeometry(run, t, w).rotateZ(tilt).rotateY(sky).translate(from[0] + dx / 2, (F + by) / 2 + y, from[1] + dz / 2), (_x, yy) => (m === 'tile' && yy < by - 0.6 ? 0.8 : 1));
    for (const v of [-hw + 0.1, hw - 0.1]) { 
      // 不鏽鋼雙層扶手，靠停車場側到忠孝樓前往外展開
      const flare = v < 0 ? 0.8 : 0, legs: Point[] = [[v < 0 ? 1.6 : 0.4, v], [run - 3, v], [run, v - flare]];
      legs.slice(1).forEach(([s1, v1], i) => {
        const [s0, v0] = legs[i]!, a = spot(s0, v0), c = spot(s1, v1), level = (s: number) => F + ((by - F) * s) / run, len = Math.hypot(c[0] - a[0], c[1] - a[1]), turn = -Math.atan2(c[1] - a[1], c[0] - a[0]), tip = Math.atan2(level(s1) - level(s0), len), mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, my = (level(s0) + level(s1)) / 2;
        for (const [h, t] of [[1.1, 0.06], [0.84, 0.05], [0.2, 0.04]] as const) k.add('stainless', new THREE.BoxGeometry(len, t, t).rotateZ(tip).rotateY(turn).translate(mx, my + h, mz));
        k.add('kerbTile', new THREE.BoxGeometry(len, 0.2, 0.16).rotateZ(tip).rotateY(turn).translate(mx, my + 0.05, mz));
        const posts = Math.max(1, Math.round(len / 1.5)), bars = fine ? Math.round(len / 0.16) : 0;
        for (let j = 0; j <= posts; j++) { const t = j / posts; k.part('bridgePost', 'stainless', () => new THREE.BoxGeometry(0.06, 1.1, 0.06).translate(0, 0.55, 0), a[0] + (c[0] - a[0]) * t, level(s0 + (s1 - s0) * t), a[1] + (c[1] - a[1]) * t, turn); }
        for (let j = 0; j <= bars; j++) { const t = j / bars; k.part('bridgeBar', 'stainless', () => new THREE.BoxGeometry(0.025, 0.64, 0.025).translate(0, 0.52, 0), a[0] + (c[0] - a[0]) * t, level(s0 + (s1 - s0) * t), a[1] + (c[1] - a[1]) * t, turn); }
      });
    }
    // 往外展開處的三角形橋面
    { const o = hw - 0.1, p = [spot(run - 3, -o), spot(run, -o), spot(run, -o - 0.8)]; for (const [m, t0, t1] of [['tile', by - 0.7, by - 0.05], ['pebble', by - 0.05, by - 0.004]] as const) k.add(m, poly(p, t0, t1)); }
    // 忠孝樓出口的弧形採光罩與兩根立柱
    if (fine) {
      const depth = 2.3, wide = 2 * hw + 0.3, drop = 0.75, [cx0, cz0] = spot(run - 0.1, -0.1), at = (g: THREE.BufferGeometry) => g.rotateY(sky + P).translate(cx0, by, cz0), eaves = 2.62;
      const curve = (u: number): [number, number] => [depth * Math.sin((u * P) / 2), eaves + drop * Math.cos((u * P) / 2) - 0.1], n = 6;
      for (let i = 0; i < n; i++) {
        const [xa, ya] = curve(i / n), [xb, yb] = curve((i + 1) / n), len = Math.hypot(xb - xa, yb - ya), tip = Math.atan2(yb - ya, xb - xa), place = (g: THREE.BufferGeometry, w: number) => at(g.rotateZ(tip).translate((xa + xb) / 2, (ya + yb) / 2, w));
        k.add('skylight', place(new THREE.BoxGeometry(len, 0.03, wide), 0));
        for (let j = 0; j <= 4; j++) k.add('cream', place(new THREE.BoxGeometry(len + 0.02, 0.07, 0.07), -wide / 2 + (wide * j) / 4));
      }
      for (const [u, h] of [[0.06, eaves + drop - 0.12], [depth, eaves - 0.12], [depth * 0.71, eaves + drop * 0.71 - 0.1]] as const) k.add('cream', at(new THREE.BoxGeometry(0.1, 0.12, wide).translate(u, h, 0)));
      for (const s of [-1, 1]) { k.add('cream', at(new THREE.BoxGeometry(0.1, eaves, 0.1).translate(depth, eaves / 2 - 0.1, s * (hw - 0.05)))); k.add('cream', at(new THREE.BoxGeometry(depth, 0.1, 0.08).translate(depth / 2, eaves - 0.12, (s * wide) / 2)));
        const side = new THREE.Shape([new THREE.Vector2(0, eaves - 0.1), ...Array.from({ length: 9 }, (_, i) => new THREE.Vector2(...curve(i / 8)))]);
        k.add('skylight', at(new THREE.ExtrudeGeometry(side, { depth: 0.03, bevelEnabled: false }).translate(0, 0, (s * wide) / 2 - 0.015)));
      }
      // 橋頭的截水溝蓋
      k.add('dark', new THREE.BoxGeometry(0.3, 0.02, 2 * hw - 0.5).rotateZ(tilt).rotateY(sky).translate(...((): [number, number, number] => { const [x, z] = spot(run - 2.6, 0); return [x, F + ((by - F) * (run - 2.6)) / run + 0.004, z]; })()));
    }
    for (const s of [run * 0.38, run * 0.8]) for (const v of [-hw + 0.35, hw - 0.35]) { const [x, z] = spot(s, v); k.add('tile', new THREE.BoxGeometry(0.55, 3, 0.55).rotateY(sky).translate(x, F + ((by - F) * s) / run - 0.6 - 1.5, z)); k.add('tile', new THREE.BoxGeometry(0.55, 2, 0.55).rotateY(sky).translate(x, -up + 0.2, z)); }
    // 平台、無障礙坡道與往操場側的階梯
    k.box('clay', [t0, base, zt], [1.6, 0, z1]);
    k.add('clay', slope([[1.6, base], [10.6, base], [10.6, -up + 0.03], [1.6, 0]], 1.9).translate(0, 0, z1 - 0.95));
    for (const z of [z1 - 0.06, z1 - 1.84]) rail(z > z1 - 1 ? t0 + 0.6 : 1.7, z, 1.6, z, 0);
    for (const z of [z1 - 0.06, z1 - 1.84]) rail(1.6, z, 10.6, z, 0, -up);
    const drop = low + 0.35, n = 13;
    for (let i = 0; i < n; i++) k.box('clay', [t0 - 0.31 * (i + 1), base, z1 - 2.6], [t0 - 0.31 * i, (drop * (i + 1)) / (n + 1), z1 - 0.7]);
    for (const z of [z1 - 0.75, z1 - 2.55]) rail(t0, z, t0 - 0.31 * n, z, 0, drop);
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials), split = bands[0]!;
    for (const [m, y0, y1] of [['clay', base, split], ['tile', split, top]] as const) k.box(m, [-face, y0, -side], [face, y1, side]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) for (const [m, y0, y1] of [['clay', base, split], ['tile', split, high], ['cap', high, high + 0.35]] as const) k.box(m, [sx * tx, y0, sz * tz], [sx * W, y1, sz * H]);
      k.box('tile', [sx * face, 3 * F, -tz], [sx * (face + size('boxReach')), 4 * F + 0.7, tz]);
      k.box('glass', [sx * face, 3 * F + 0.8, -7], [sx * (face + size('boxReach') + 1.4), bands[3]!, 7]);
      for (const f of [1, 2]) k.box('glass', [sx * face, sill(bands[f]!), -tz + 0.8], [sx * (face + 0.05), bands[f]!, tz - 0.8]);
    }
    k.box('cap', [face, 3.05, -3.75], [face + size('porchReach'), 4.6, 3.75]);
    return k.build(b.id);
  }

  const near = make(true), name = letters('樓大合綜', 0.95, 1.5, false, '#e8c877', BROWN);
  name.position.set(face + size('porchReach') + 0.03, 3.76, 0);
  name.rotation.y = Math.PI / 2;
  near.add(name);
  const lod = new THREE.LOD(), far = mass();
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], up, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
