import * as THREE from 'three';
import type { Building, OldLibraryDetail, Point } from '../data/campus.ts';
import { boxes, Kit, type Hole, type Shade } from './kit.ts';
import { prism } from './shapes.ts';
import { palette, plates, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/**
 * 圖書館（舊館）。區域座標：X 正向為東南（校內草坪側），Z 正向為西南（入口側）、負向為東北（路側）。
 * 前段是 3 樓外挑的方盒，後段是較窄的後棟，中間夾弧形樓梯塔。尺寸皆為照片與地圖推估。
 */
export function buildOldLibrary(b: Building, d: OldLibraryDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const slab = size('slab'), F = size('clearHeight') + slab, base = -size('plinth');
  const [X0, X1, Z0, Z1] = d.box, [W0, W1, V0, V1] = d.wing, low = 2 * F - 0.5, crown = low + size('boxHeight'), wingTop = crown - 0.8;
  const inset = size('overhang'), gx0 = X0 + inset, gx1 = X1 - inset, front = Z1 - size('arcadeDepth');
  const materials = { ...palette(b.color, '#dedfd9'), tile: flat('#e9e6de'), rail: flat('#a7a49d', { roughness: 0.5, metalness: 0.25 }), shutter: flat('#7f8d92', { roughness: 0.6 }), rust: flat('#a89c8c'), topiary: flat('#7d9272') };

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, solarRoof, rail } = trim(k, fine, F);
    const under = (y: number): Shade => (_x, yy) => (yy < y ? 0.78 : 1);

    // ---- 平台與前段 1、2 樓 ----
    k.box('concrete', [X0, base, Z0], [X1, 0, Z1 + 0.4]);
    for (let i = 0; i < 4; i++) k.box('concrete', [-4, base, Z1 + 0.4], [4, (base * i) / 4, Z1 + 0.4 + 0.34 * (i + 1)]);
    const sill = 0.9, sets = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n);
    const holes = (at: number[], y: number, w: number): Hole[] => at.flatMap((m) => [{ x: m - w / 2, y: y + sill, w, h: 1.6 }, { x: m - w / 2, y: y + sill + 1.75, w, h: 0.5 }]);
    const glaze = (at: number[], y: number, w: number, put: (m: number) => [number, number, number]) => at.forEach((m) => {
      const [x, z, turn] = put(m);
      window(x, y + sill, w, 1.6, z, 'glass', turn, 2, 3);
      window(x, y + sill + 1.75, w, 0.5, z, 'glass', turn, 2);
    });
    const sideZ = sets(Z0 + 0.7, front - 0.2, 4), frontX = sets(gx0 + 0.2, gx1 - 0.2, 8);
    for (const f of [0, 1]) {
      const y = F * f, y0 = f ? y : 0;
      for (const x of [gx0, gx1]) { k.sideWall('tile', Z0 + 0.4, front, y0, y + F, x, 0.24, holes(sideZ, y, 1.25)); glaze(sideZ, y, 1.25, (m) => [x, m, P / 2]); }
      const open = f ? frontX : frontX.filter((_, i) => i !== 3 && i !== 4);
      k.wall('tile', gx0, gx1, y0, y + F, front, 0.24, [...holes(open, y, 1.3), ...(f ? [] : [{ x: -1.7, y: 0.02, w: 3.4, h: 2.9 }])], 0.93);
      glaze(open, y, 1.3, (m) => [m, front, 0]);
    }
    window(0, 0.02, 3.4, 2.9, front, 'curtain', 0, 4, 2, 'dark');
    k.box('tile', [gx0, 0, Z0 + 0.3], [gx1, low, Z0 + 0.5]);
    // 圓柱廊：2 樓高度有橫梁拉回牆面
    const cz = Z1 - 0.65, columns = sets(gx0 - 1.75, gx1 + 1.75, 6);
    for (const x of columns) {
      k.part('roundColumn', 'tile', () => new THREE.CylinderGeometry(0.34, 0.34, low, 18).translate(0, low / 2, 0), x, 0, cz);
      k.box('tile', [x - 0.12, F - 0.55, front], [x + 0.12, F + 0.15, cz], 0.95);
      if (fine) k.box('white', [x - 0.15, low - 0.35, front], [x + 0.15, low, Z1 - 0.1], 0.84);
    }
    if (fine) for (const x of [X0 + 0.1, X1 - 0.1]) for (const z of sideZ) k.box('white', [Math.min(x, x > 0 ? gx1 : gx0), low - 0.32, z - 1.2], [Math.max(x, x > 0 ? gx1 : gx0), low, z - 0.95], 0.84);

    // ---- 3 樓外挑方盒：實牆帶、連續窗、窗上格梁、女兒牆 ----
    const w0 = low + 1.5, w1 = w0 + 1.8, r1 = w1 + 0.7;
    k.box('tile', [X0, low, Z0], [X1, w0, Z1], under(low + 0.1));
    k.box('dark', [X0 + 0.22, w0, Z0 + 0.3], [X1 - 0.22, w1, Z1 - 0.22], 0.9);
    k.box('tile', [X0 - 0.12, w1, Z0], [X1 + 0.12, w1 + 0.1, Z1 + 0.12]);
    k.box('tile', [X0 + 0.55, w1, Z0 + 0.2], [X1 - 0.55, r1, Z1 - 0.55], 0.8);
    k.box('tile', [X0, r1, Z0], [X1, crown, Z1]);
    k.box('accent', [X0 - 0.03, crown, Z0 - 0.03], [X1 + 0.03, crown + 0.08, Z1 + 0.03]);
    k.box('roof', [X0 + 0.35, crown - 0.02, Z0 + 0.35], [X1 - 0.35, crown + 0.1, Z1 - 0.35]);
    k.box('tile', [X0 - 0.02, low - 0.02, Z0 - 0.03], [X1 + 0.02, crown - 0.02, Z0 + 0.8]);
    const [p0, p1] = d.pavilion;
    const band = (a: number, c: number, put: (m: number) => [number, number, number]) => {
      const n = Math.max(1, Math.round((c - a) / 0.8)), w = (c - a) / n;
      for (let i = 0; i < n; i++) { const [x, z, t] = put(a + w * (i + 0.5)); window(x, w0, +w.toFixed(3), 1.8, z, i % 4 === 3 ? 'glass' : 'curtain', t, 1, 1, 'dark'); }
      const m = Math.round((c - a) / 1.45);
      if (fine) for (let i = 0; i <= m; i++) { const [x, z, t] = put(a + ((c - a) * i) / m); k.part('lintelPost', 'tile', () => new THREE.BoxGeometry(0.16, r1 - w1, 0.5).translate(0, (r1 - w1) / 2, -0.2), x, w1, z, t); }
    };
    band(Z0 + 0.9, Z1 - 0.15, (m) => [X1 - 0.1, m, P / 2]);
    band(Z0 + 0.9, Z1 - 0.15, (m) => [X0 + 0.1, m, -P / 2]);
    band(p1 + 0.05, X1 - 0.15, (m) => [m, Z1 - 0.1, 0]);
    band(X0 + 0.15, p0 - 0.05, (m) => [m, Z1 - 0.1, 0]);
    // 入口上方外凸量體：兩側厚牆，中間內凹
    const out = Z1 + size('pavilionDepth'), high = crown + 0.65, fin = 1.7;
    for (const [a, c] of [[p0, p0 + fin], [p1 - fin, p1]] as const) k.box('tile', [a, low - 0.35, Z1 - 0.6], [c, high, out], under(low - 0.2));
    k.box('tile', [p0 + fin, low - 0.35, Z1 - 0.6], [p1 - fin, w0 + 0.3, out - 0.3], under(low - 0.2));
    k.box('tile', [p0 + fin, w0, Z1 - 0.6], [p1 - fin, crown + 0.1, Z1 + 0.05], 0.88);
    window((p0 + p1) / 2, w0 + 0.3, 2.6, 2.2, Z1 + 0.09, 'glass', 0, 3, 2, 'dark');
    solarRoof(X0 + 1, X1 - 1, (Z0 + Z1) / 2, crown - 0.75);

    // ---- 前後段之間的內凹處：1 樓側門、2 樓天橋門 ----
    k.box('tile', [W0 + 1, 0, V1 - 1.2], [W1 - 0.4, wingTop - 0.3, Z0 + 0.4], 0.9);
    k.box('shutter', [W1 - 0.4, F + 0.1, V1 + 0.1], [W1 - 0.34, F + 2.6, Z0 - 0.1], 0.85);
    k.box('dark', [W1 - 0.4, 0, V1 + 0.2], [W1 - 0.34, 2.4, Z0 - 0.2], 0.7);
    k.box('tile', [W1 - 0.4, F + 2.6, V1 - 0.1], [W1 + 0.5, F + 2.78, Z0]);

    // ---- 弧形樓梯塔：兩片弧牆夾一道直立窗縫 ----
    const reach = size('towerReach'), tz = V1 - 0.1, cut = tz - 2.4, cut2 = cut - 0.65, end = cut2 - 1.15, th = crown + size('towerRise'), n = fine ? 14 : 6;
    const curve = (z0: number, z1: number, up: boolean): Point[] => Array.from({ length: n + 1 }, (_, i) => { const a = (P / 2) * (i / n); return [W1 - 0.2 + (reach + 0.2) * (up ? Math.sin(a) : Math.cos(a)), -(up ? z0 + (z1 - z0) * (1 - Math.cos(a)) : z0 + (z1 - z0) * Math.sin(a))]; });
    k.add('tile', prism([...curve(tz, cut, true), [W1 - 0.2, -cut]], base, th));
    k.add('tile', prism([[W1 - 0.2, -cut2], ...curve(cut2, end, false)], base, th));
    k.box('tile', [W1 - 0.2, base, cut2], [W1 + reach - 0.45, th - 0.4, cut], 0.9);
    for (const y of [F * 1.72, F * 2.62]) window(W1 + reach - 0.42, y, 0.55, 1.6, (cut + cut2) / 2, 'glass', P / 2, 1, 3);

    // ---- 後棟 ----
    const a = V0 + 2, bands = sets(end - 7.6, end - 2.4, 3), small = end - 1.2;
    const wall: Hole[] = [
      ...holes(bands, F, 1.35), { x: end - 7.6, y: 2 * F + 0.95, w: 5.2, h: 1.7 },
      { x: small - 0.55, y: 2 * F + 1.9, w: 1.1, h: 0.45 }, { x: small - 0.55, y: F + 2.3, w: 1.1, h: 0.45 },
    ];
    k.sideWall('tile', V0, end + 0.2, base, wingTop, W1 - 0.1, 0.24, wall);
    glaze(bands, F, 1.35, (m) => [W1 - 0.1, m, P / 2]);
    for (let i = 0; i < 6; i++) window(W1 - 0.1, 2 * F + 0.95, 0.866, 1.7, end - 7.6 + 0.433 + i * 0.8667, 'glass', P / 2, 1, 2, 'dark');
    for (const y of [2 * F + 1.9, F + 2.3]) window(W1 - 0.1, y, 1.1, 0.45, small, 'glass', P / 2, 2);
    k.box('tile', [W1 - 0.05, 2 * F + 2.72, end - 7.8], [W1 + 0.22, 2 * F + 2.84, end - 2.2]);
    k.box('rust', [W1, 0, end - 5.4], [W1 + 0.05, 2.9, end - 2.9], 0.9);
    k.box('dark', [W1, 0, a], [W1 + 0.04, 2.5, a + 1.6], 0.8);
    k.box('tile', [W0, base, V0], [W0 + 0.24, wingTop, V1]);
    k.box('tile', [W0, base, V1 - 0.24], [W1 - 0.4, wingTop, V1]);
    const row = sets(W0 + 0.4, W1 - 0.4, 7);
    const [j0, j1] = d.backBox, endHoles: Hole[] = [...holes(row, F, 1.35), { x: W0 + 0.5, y: 2 * F + 1.3, w: j0 - W0 - 0.7, h: 0.7 }, { x: j1 + 0.2, y: 2 * F + 1.3, w: W1 - j1 - 0.7, h: 0.7 }];
    k.wall('tile', W0, W1, base, wingTop, V0, 0.24, endHoles);
    glaze(row, F, 1.35, (m) => [m, V0, 0]);
    for (const h of endHoles.slice(-2)) window(h.x + h.w / 2, h.y, +h.w.toFixed(2), 0.7, V0, 'glass', 0, 4, 1, 'dark');
    k.box('white', [W0 + 0.2, wingTop - 0.4, V0 + 0.1], [W1 - 0.2, wingTop - 0.1, V1], 0.95);
    k.box('roof', [W0 + 0.3, wingTop - 0.1, V0 + 0.3], [W1 - 0.3, wingTop - 0.02, V1 - 0.3]);
    // 路側 3 樓外凸量體
    const zb = V0 - 1.2;
    k.box('tile', [j0, 2 * F - 0.4, zb], [j1, wingTop + 0.7, V0 + 0.3], under(2 * F - 0.2));
    window((j0 + j1) / 2, 2 * F + 1.1, 2.9, 1.45, zb - 0.02, 'glass', 0, 4, 2);
    // 路側搭接的鐵皮斜頂
    k.box('rust', [W0 - 1.5, base, V0 - 3], [W1 - 2.4, 1.9, V0 - 0.1]);
    k.add('steel', new THREE.BoxGeometry(W1 - W0 - 0.5, 0.08, 3.7).rotateX(-0.24).translate((W0 + W1) / 2 - 1.95, 2.35, V0 - 1.65));
    if (fine) k.part('shedEdge', 'accent', () => boxes([[0, 0, 0, W1 - W0 - 0.5, 0.16, 0.08]]), (W0 + W1) / 2 - 1.95, 2.84, V0 - 0.05);

    // 入口兩側的無障礙坡道扶手
    rail(X1 - 1.4, Z1 + 0.35, 4.4, Z1 + 0.35, 0);
    rail(X0 + 1.4, Z1 + 0.35, -4.4, Z1 + 0.35, 0);
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    k.box('tile', [gx0, base, Z0], [gx1, low, front], 0.92);
    k.box('tile', [X0, low, Z0], [X1, crown, Z1]);
    k.box('dark', [X0 - 0.02, low + 1.5, Z0 + 0.8], [X1 + 0.02, low + 3.3, Z1 + 0.02]);
    k.box('accent', [X0, crown, Z0], [X1, crown + 0.08, Z1]);
    k.box('tile', [d.pavilion[0], low - 0.35, Z1], [d.pavilion[1], crown + 0.65, Z1 + 1.2]);
    k.box('tile', [W0, base, V0], [W1, wingTop, Z0]);
    k.box('tile', [W1, base, V1 - 4], [W1 + 2, crown + 0.8, V1]);
    return k.build(b.id);
  }

  // 入口字牌：校方確認為「圖書館」，照片中由右往左排列
  const near = make(true), sign = plates('館書圖', (d.pavilion[0] + d.pavilion[1]) / 2, low + 0.9, Z1 + size('pavilionDepth') - 0.28, 0.65, '#e9e6de', '#dcc3b4', '#6b5148');
  sign.rotation.y = 0;
  near.add(sign);
  const lod = new THREE.LOD(), far = mass();
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], -base, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
