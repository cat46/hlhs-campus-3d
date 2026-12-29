import * as THREE from 'three';
import { plinth, type Building, type GymDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { boxes, Kit, type Hole } from './kit.ts';
import { letters } from './sign.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });
type Rect = [x0: number, x1: number, z0: number, z1: number];
const BAND = '#c9c3b8';

/** 上大下小的斗形外框（只有四個側面）；inside 為朝內的面 */
function tub([a0, a1, c0, c1]: Rect, [b0, b1, d0, d1]: Rect, y0: number, y1: number, inside = false) {
  const lo = [[a0, c0], [a1, c0], [a1, c1], [a0, c1]], hi = [[b0, d0], [b1, d0], [b1, d1], [b0, d1]], pos: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, p = [lo[i]!, lo[j]!, hi[j]!, hi[i]!].map(([x, z], n) => [x!, n < 2 ? y0 : y1, z!]);
    for (const n of inside ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(...p[n]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * 體育館。區域座標：X 正向為東北（忠孝樓側），負向為西南（藝能大樓側）；Z 負向為正面。y=0 是大門平台的高度。
 * 柱網為 11 × 5 格。正面 2 樓外挑 9 間百葉窗，四周是往外斜的大屋簷，中央為四柱大門。
 * 西南面與背面沒有照片，只做素牆。尺寸皆為照片與地圖推估。
 */
export function buildGym(b: Building, d: GymDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), up = size('plinth'), base = -up - 1, X = size('length') / 2, Z = size('depth') / 2, p = size('length') / d.baysLong, ps = size('depth') / d.baysWide;
  const sill = F + 0.45, head = sill + size('louvreHeight'), soffit = head + 0.2, lip = soffit + 0.35, top = soffit + size('fasciaHeight'), over = size('eaveReach'), flare = size('fasciaFlare');
  const box = Z + size('boxReach'), wide = ((d.baysLong - 2) / 2) * p, deck = box + size('porticoDepth'), porch = size('porticoHeight'), pw = size('porticoWidth') / 2;
  const materials = {
    ...palette(b.color), tile: flat('#e3ddd2'), band: flat(BAND), pink: flat('#cbaba0'), rose: flat('#d6bfb5'), louvre: flat('#6f6259', { roughness: 0.7 }), mint: flat('#b0c8bf', { roughness: 0.55 }), moss: flat('#869888'),
    rail: flat('#a5a6a3', { roughness: 0.4, metalness: 0.3 }), step: rainable(flat('#dcc3b6')), carpet: rainable(flat('#a38384')), door: flat('#8d6263'), tar: rainable(flat('#8a8a85')),
  };
  const long = Array.from({ length: d.baysLong - 2 }, (_, i) => -wide + p * (i + 0.5)), short = Array.from({ length: d.baysWide }, (_, i) => -Z + ps * (i + 0.5));

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, rail, slope } = trim(k, fine, F);
    const under = (y0: number, v = 0.74) => (_x: number, y: number) => (y < y0 ? v : 1);
    const louvre = (x: number, y: number, w: number, h: number, z: number, turn: number) => k.part(`louvre${w.toFixed(2)}x${h.toFixed(2)}`, 'louvre', () => {
      const n = fine ? Math.round(h / 0.19) : 0;
      return boxes([[0, h / 2, -0.06, w, h, 0.02], ...Array.from({ length: n }, (_, i): [number, number, number, number, number, number] => [0, (h * (i + 0.5)) / n, 0.02, w, 0.11, 0.07]), ...(n ? [[0, h / 2, 0.02, 0.07, h, 0.09] as [number, number, number, number, number, number]] : [])]);
    }, x, y, z, turn);
    /** 米白與粉紅相間的橫條磚；d 為凸出方向 */
    const stripes = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      k.box(fine ? 'tile' : 'rose', [x0, y0, z0], [x1, y1, z1]);
      if (fine) for (let y = y0 + 0.08; y + 0.1 < y1; y += 0.27) k.box('pink', [x0 - 0.012, y, z0 - 0.012], [x1 + 0.012, y + 0.13, z1 + 0.012]);
    };

    // ---- 主體 ----
    k.box('tile', [-X, base, -Z + 0.4], [X - 0.4, soffit, Z]);
    const ground: Hole[] = long.filter((_, i) => i !== 4).map((x) => ({ x: x - 1.85, y: 0.25, w: 3.7, h: 2.25 }));
    const end = (X + wide) / 2;
    ground.push({ x: -1.9, y: 0.02, w: 3.8, h: 2.5 }, { x: end - 0.42, y: F - 1.6, w: 0.84, h: soffit - F + 1.1 }, { x: -wide - 0.75, y: 0.02, w: 1.05, h: 2.15 }, { x: -X + 0.15, y: 1.72, w: 1.05, h: 2.1 });
    k.wall('tile', -X, X, base, soffit, -Z + 0.2, 0.4, ground, (_x, y) => (y > soffit - 0.6 ? 0.88 : 1));
    for (const x of long.filter((_, i) => i !== 4)) {
      window(x, 0.25, 3.7, 2.25, -Z + 0.34, 'dark', 0, 12, 7, 'louvre');
      stripes(x - 1.35, x + 1.35, 0.25, 1.95, -Z + 0.1, -Z + 0.3);
    }
    stripes(-X, -wide + 0.02, base, -0.02, -Z - 0.05, -Z);
    stripes(-wide, -pw, base, 0.2, -Z - 0.05, -Z);
    window(end, F - 1.6, 0.84, soffit - F + 1.1, -Z + 0.3, 'dark', 0, 1, 8, 'louvre');
    // 大門：上方為鐵花格，下方為暗紅色門扇
    k.box('door', [-1.9, 0, -Z + 0.3], [1.9, 2.1, -Z + 0.38]);
    window(0, 2.1, 3.8, 0.42, -Z + 0.32, 'dark', 0, 14, 2, 'louvre');
    if (fine) for (const x of [-0.95, 0, 0.95]) k.box('dark', [x - 0.02, 0, -Z + 0.27], [x + 0.02, 2.1, -Z + 0.31]);
    for (const [x, y, h] of [[-wide - 0.225, 0.02, 2.15], [-X + 0.675, 1.72, 2.1]] as const) k.box('dark', [x - 0.52, y, -Z + 0.3], [x + 0.52, y + h, -Z + 0.38]);

    // ---- 2 樓外挑的 9 間百葉窗 ----
    const front: Hole[] = long.flatMap((x) => [-1, 1].map((s) => ({ x: x + s * 1.13 - 0.95, y: sill, w: 1.9, h: head - sill })));
    k.wall('tile', -wide, wide, F - 0.25, soffit, -box + 0.06, 0.12, front);
    k.wall('pink', -wide + 0.1, wide - 0.1, F - 0.2, soffit, -box + 0.33, 0.42, front);
    for (const h of front) louvre(h.x + 0.95, sill, 1.9, head - sill, -box + 0.45, P);
    for (const s of [-1, 1]) k.box('tile', [s * wide - (s > 0 ? 0.3 : 0), F - 0.25, -box + 0.001], [s * wide + (s > 0 ? 0 : 0.3), soffit, -Z]);
    k.box('tile', [-wide, F - 0.25, -box + 0.12], [wide, F + 0.1, -Z], under(F - 0.2));
    for (let i = 0; i <= long.length; i++) { const x = Math.max(-wide + 0.2, Math.min(wide - 0.2, -wide + p * i)); if (Math.abs(x) > pw) k.box('tile', [x - 0.16, F - 0.6, -box + 0.25], [x + 0.16, F - 0.24, -Z], 0.82); }

    // ---- 東北面：5 間百葉窗、鐵窗與側門 ----
    const side: Hole[] = short.flatMap((z) => [-1, 1].map((s) => ({ x: z + s * 0.93 - 0.76, y: F + 1.2, w: 1.52, h: 2.25 })));
    const low: [number, number, number, number][] = [-1, 1].flatMap((s): [number, number, number, number][] => [[s * (Z - 2.55), 0.7, 3.5, 0.97], [s * (ps + 0.2), -0.1, 1.2, 1.75], [s * (ps - 1.05), 0.85, 0.55, 0.8]]);
    k.sideWall('tile', -Z, Z, base, soffit, X - 0.06, 0.12, [...side, ...low.map(([z, y, w, h]) => ({ x: z - w / 2, y, w, h })), { x: -2.3, y: -up + 0.03, w: 4.6, h: up + 1.7 }], (_x, y) => (y > soffit - 0.6 ? 0.88 : 1));
    k.sideWall('pink', -Z + 0.4, Z - 0.1, F + 0.5, soffit - 0.1, X - 0.25, 0.26, side);
    for (const h of side) louvre(X - 0.32, h.y, h.w, h.h, h.x + h.w / 2, P / 2);
    for (const [z, y, w, h] of low) window(X - 0.16, y, w, h, z, 'dark', P / 2, Math.max(3, Math.round(w / 0.16)), 1, 'louvre');
    k.box('dark', [X - 0.36, -up, -2.3], [X - 0.3, 1.75, 2.3]);
    k.box('concrete', [X - 0.02, F - 0.18, -Z - 0.012], [X + 0.012, F - 0.1, Z]);
    k.box('concrete', [wide, F - 0.18, -Z - 0.012], [X, F - 0.1, -Z + 0.02]);

    // ---- 大屋簷：下緣直邊、往外斜的簷板、粉紅收邊 ----
    const grow = (r: number): Rect => [-X - r, X + r, -Z - r, Z + r], lo = grow(over), hi = grow(over + flare), inn = grow(over + flare - 0.35);
    k.box('tile', [lo[0], soffit, lo[2]], [lo[1], lip, lo[3]], under(soffit + 0.05, 0.78));
    k.add('band', tub(lo, hi, lip, top));
    k.add('moss', tub(grow(over - 0.2), inn, lip, top + 0.1, true));
    k.box('moss', [lo[0] + 0.1, lip, lo[2] + 0.1], [lo[1] - 0.1, lip + 0.12, lo[3] - 0.1]);
    const rim = ([x0, x1, z0, z1]: Rect, w: number, y0: number, y1: number, open = false) => {
      k.box('pink', [x0, y0, z0], [x1, y1, z0 + w]);
      if (!open) k.box('pink', [x0, y0, z1 - w], [x1, y1, z1]);
      for (const x of [x0, x1 - w]) k.box('pink', [x, y0, z0 + w], [x + w, y1, z1 - (open ? 0 : w)]);
    };
    rim([hi[0] - 0.04, hi[1] + 0.04, hi[2] - 0.04, hi[3] + 0.04], 0.4, top - 0.02, top + 0.16);
    for (let i = 0; i <= d.baysWide; i++) { const z = -Z + ps * i; for (const s of [-1, 1]) k.box('tile', [Math.min(s * X, s * (X + over - 0.2)), soffit - 0.32, z - 0.16], [Math.max(s * X, s * (X + over - 0.2)), soffit + 0.02, z + 0.16], 0.86); }
    for (const x of [-X, X]) k.box('tile', [x - 0.16, soffit - 0.32, -Z - over + 0.2], [x + 0.16, soffit + 0.02, -Z], 0.86);
    const hook = () => boxes([[-0.21, 0.38, 0.28, 0.13, 0.76, 0.56], [0.21, 0.38, 0.28, 0.13, 0.76, 0.56], [0, 0.22, 0.24, 0.3, 0.2, 0.46]]);
    for (const x of [-end, ...long, end]) k.part('hook', 'pink', hook, x, lip - 0.06, -Z - over, P);
    for (const z of short) k.part('hook', 'pink', hook, X + over, lip - 0.06, z, P / 2);

    // ---- 綠色金屬屋頂 ----
    const rx = X + over - 1.5, rz = Z + over - 1.3, eave = top + 0.05, ridge = eave + 1.15;
    k.box('moss', [-rx + 0.1, lip, -rz + 0.1], [rx - 0.1, eave, rz - 0.1]);
    k.add('mint', slope([[-rz - 0.15, eave - 0.05], [rz + 0.15, eave - 0.05], [rz + 0.15, eave + 0.08], [0, ridge], [-rz - 0.15, eave + 0.08]], rx * 2).rotateY(P / 2));
    if (fine) {
      const run = Math.hypot(rz + 0.15, ridge - eave - 0.08), tilt = Math.atan2(ridge - eave - 0.08, rz + 0.15), n = Math.round((rx * 2) / 0.75);
      for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.part(`seam${s}`, 'mint', () => new THREE.BoxGeometry(0.07, 0.07, run).rotateX(s * tilt), -rx + (2 * rx * i) / n, (eave + 0.08 + ridge) / 2 + 0.02, (s * (rz + 0.15)) / 2);
    }
    for (const x of [-rx - 0.12, rx - 0.12]) k.add('mint', slope([[-rz - 0.2, eave - 0.1], [rz + 0.2, eave - 0.1], [rz + 0.2, eave + 0.25], [0, ridge + 0.2], [-rz - 0.2, eave + 0.25]], 0.24).rotateY(P / 2).translate(x + 0.12, 0, 0), 0.94);
    for (const x of [3.5 * p, 0, -3 * p]) k.box('steel', [x - 0.45, eave - 0.45, -rz - 0.35], [x + 0.45, eave + 0.1, -rz + 0.2]);

    // ---- 大門雨庇與四柱 ----
    const y1 = F + 0.4, a: Rect = [-pw + 0.95, pw - 0.95, -deck + 0.95, -box + 0.05], c: Rect = [-pw, pw, -deck, -box + 0.05];
    k.add('band', tub(a, c, porch + 0.18, y1));
    k.box('tile', [a[0], porch, a[2]], [a[1], porch + 0.18, -Z], under(porch + 0.05, 0.7));
    k.add('tar', tub([a[0] + 0.3, a[1] - 0.3, a[2] + 0.3, a[3]], [c[0] + 0.3, c[1] - 0.3, c[2] + 0.3, c[3]], porch + 0.15, y1 + 0.02, true));
    k.box('tar', [a[0] + 0.1, porch + 0.2, a[2] + 0.1], [a[1] - 0.1, y1 - 0.65, -box]);
    for (const x of [-pw / 2, 0, pw / 2]) k.box('tar', [x - 0.18, y1 - 0.7, a[2] + 0.1], [x + 0.18, y1 - 0.12, -box]);
    k.box('tar', [a[0] + 0.1, y1 - 0.7, (c[2] + c[3]) / 2 - 0.18], [a[1] - 0.1, y1 - 0.12, (c[2] + c[3]) / 2 + 0.18]);
    rim([c[0] - 0.03, c[1] + 0.03, c[2] - 0.03, c[3]], 0.34, y1 - 0.02, y1 + 0.16, true);
    const cz = -deck + 2.1;
    for (const x of [-7.2, -2.4, 2.4, 7.2]) {
      k.part('foot', 'pink', () => new THREE.CylinderGeometry(0.56, 0.6, 0.62, 8).rotateY(P / 8).translate(0, 0.31, 0), x, 0, cz);
      k.part('footCap', 'pink', () => new THREE.CylinderGeometry(0.64, 0.64, 0.1, 20), x, 0.67, cz);
      k.part('shaft', fine ? 'tile' : 'rose', () => new THREE.CylinderGeometry(0.44, 0.47, porch - 0.72, fine ? 24 : 12).translate(0, porch / 2 + 0.36, 0), x, 0, cz);
      k.part('capital', 'pink', () => new THREE.CylinderGeometry(0.64, 0.5, 0.2, 20), x, porch - 0.1, cz);
      if (fine) for (let y = 0.86; y < porch - 0.25; y += 0.25) k.part('ring', 'pink', () => new THREE.CylinderGeometry(0.475, 0.475, 0.12, 24), x, y, cz);
    }
    // 平台、台階、兩側橫條矮牆與扶手
    const s0 = -deck + 1.2, tread = 0.33, steps = 7, hw = 8.8, foot = s0 - tread * (steps - 1);
    k.box('carpet', [-hw, base, s0], [hw, 0, -Z]);
    for (let i = 1; i < steps; i++) k.box('step', [-hw, base, s0 - tread * i], [hw, (-up * i) / steps, s0 - tread * (i - 1)], (_x, y) => (y < (-up * i) / steps - 0.1 ? 0.84 : 1));
    for (const s of [-1, 1]) {
      stripes(s > 0 ? hw : -hw - 0.5, s > 0 ? hw + 0.5 : -hw, base, 0.72, foot + 0.35, s0 + 1.7);
      stripes(s > 0 ? hw : -hw - 0.5, s > 0 ? hw + 0.5 : -hw, base, -0.05, s0 + 1.7, -Z);
    }
    for (const x of [-hw + 0.1, -2.75, -2.05, 2.05, 2.75, hw - 0.1]) { rail(x, foot + 0.1, x, s0 - 0.05, -up + 0.05, 0); rail(x, s0, x, s0 + 0.55, 0); }

    // ---- 西南端的折轉階梯：先到 1 樓平台，再往上到側門 ----
    const l0 = -wide - 1.5, l1 = -wide + 1.1, zo = -Z - 1.9, n2 = 9, rise = 1.7, run = 0.28, e = l0 - run * n2;
    k.box('step', [l0, base, -Z - 3.2], [l1, 0, -Z]);
    for (let i = 1; i < 6; i++) k.box('step', [l0, base, -Z - 3.2 - 0.3 * i], [l1, (-up * i) / 6, -Z - 3.2 - 0.3 * (i - 1)]);
    for (let i = 0; i < n2; i++) k.box('step', [l0 - run * (i + 1), base, zo + 0.2], [l0 - run * i, (rise * (i + 1)) / n2, -Z]);
    k.box('step', [-X - 0.55, base, zo + 0.2], [e, rise, -Z]);
    k.add('tile', slope([[-X - 0.75, 0], [l0, 0], [l0, 0.95], [e, rise + 0.95], [-X - 0.75, rise + 0.95]], 0.2).translate(0, 0, zo + 0.1));
    k.box('tile', [-X - 0.75, 0, zo], [-X - 0.55, rise + 0.95, -Z]);
    stripes(-X - 0.76, l0, base, 0, zo, zo + 0.2);
    stripes(-X - 0.76, -X - 0.55, base, 0, zo, -Z);
    if (e < -X + 1.3) k.box('step', [-X - 0.55, rise - 0.12, -Z - 0.2], [-X + 1.3, rise, -Z]);

    // ---- 東北側門雨庇 ----
    const g0: Rect = [X - 0.05, X + 1.75, -2.75, 2.75], g1: Rect = [X - 0.05, X + 2.4, -3.35, 3.35];
    k.add('band', tub(g0, g1, 1.9, F - 0.35));
    k.box('tile', [X, 1.75, g0[2]], [g0[1], 1.92, g0[3]], under(1.8, 0.72));
    k.box('concrete', [X, F - 0.5, g1[2] + 0.1], [g1[1] - 0.1, F - 0.36, g1[3] - 0.1]);
    k.box('pink', [X, F - 0.37, g1[2] - 0.03], [g1[1] + 0.03, F - 0.2, g1[3] + 0.03]);
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials), g = (r: number): Rect => [-X - r, X + r, -Z - r, Z + r], y1 = F + 0.4;
    k.box('tile', [-X, base, -Z], [X, soffit, Z]);
    k.box('tile', [-wide, F - 0.25, -box], [wide, soffit, -Z]);
    k.box('tile', [-X - over, soffit, -Z - over], [X + over, lip, Z + over]);
    k.add('band', tub(g(over), g(over + flare), lip, top));
    k.box('pink', [-X - over - flare, top - 0.02, -Z - over - flare], [X + over + flare, top + 0.14, Z + over + flare]);
    k.add('mint', new THREE.ExtrudeGeometry(new THREE.Shape([[-Z - 0.4, top], [Z + 0.4, top], [0, top + 1.3]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 2 * X, bevelEnabled: false }).translate(0, 0, -X).rotateY(Math.PI / 2));
    for (const x of long) for (const s of [-1, 1]) k.box('louvre', [x + s * 1.13 - 0.95, sill, -box - 0.03], [x + s * 1.13 + 0.95, head, -box + 0.1]);
    for (const z of short) k.box('louvre', [X - 0.1, F + 1.2, z - 1.6], [X + 0.03, F + 3.45, z + 1.6]);
    k.box('band', [-pw + 0.4, porch, -deck + 0.4], [pw - 0.4, y1, -box]);
    k.box('pink', [-pw, y1, -deck], [pw, y1 + 0.14, -box]);
    k.box('carpet', [-8.8, base, -deck + 1.2], [8.8, 0, -Z]);
    k.box('step', [-8.8, base, -deck - 0.8], [8.8, -up / 2, -deck + 1.2]);
    for (const x of [-7.2, -2.4, 2.4, 7.2]) k.box('rose', [x - 0.4, 0, -deck + 1.7], [x + 0.4, porch, -deck + 2.5]);
    return k.build(b.id);
  }

  const near = make(true), y0 = porch + 0.18, y1 = F + 0.4, lean = Math.atan2(0.95, y1 - y0);
  // 字由右往左讀；面向正面時，右手邊是區域 X 負向
  const name = letters([...d.sign].reverse().join(''), 1.02, 4.3, false, '#8f7a45', BAND);
  name.rotation.set(-lean, Math.PI, 0, 'YXZ');
  name.rotation.x = lean;
  name.position.set(0, (y0 + y1) / 2, -deck + 0.475 - 0.03);
  near.add(name);
  const lod = new THREE.LOD(), far = mass();
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
