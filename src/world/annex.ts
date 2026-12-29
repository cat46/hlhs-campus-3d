import * as THREE from 'three';
import { plinth, type AnnexDetail, type Building } from '../data/campus.ts';
import { Kit, type Hole } from './kit.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/**
 * 體育館海側的白色大樓。區域座標與體育館同向：X 正向東北（仁愛樓側）、負向西南（游泳池側）；Z 正向海側、負向體育館側。
 * 由東北往西南：ㄈ形平屋頂圍著採光斜屋頂、較高的一段、低矮的灰色鐵皮屋。
 * 依空拍圖製作；體育館側與海側西南半段看不到，只做素牆。
 */
export function buildAnnex(b: Building, d: AnnexDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), W = size('width') / 2, top = size('roofHeight'), high = size('blockHeight'), eave = size('shedEave'), ridge = size('shedRidge'), base = -0.7;
  const [x0, x1, x2, x3] = d.sections;
  const materials = { ...palette(b.color, '#c8c6bf'), wall: flat('#eceae5'), tin: flat('#b9bdbb', { roughness: 0.6 }), pale: flat('#e4e1d8', { roughness: 0.6 }), sky: flat('#a9c6d6', { roughness: 0.3 }), steelLight: flat('#d3d5d1', { roughness: 0.6 }) };

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, slope } = trim(k, fine, F);
    const gable = (z0: number, z1: number, y: number, r: number, a: number, c: number, t = 0.12) => slope([[-z1, y], [-(z0 + z1) / 2, r], [-z0, y], [-z0, y + t], [-(z0 + z1) / 2, r + t], [-z1, y + t]], c - a).rotateY(P / 2).translate((a + c) / 2, 0, 0);

    // ---- 東北段：平屋頂與中央採光斜屋頂 ----
    const seaIn = 5.5, endIn = 4, backIn = 1.6, wallTop = top + 0.35;
    const ends: Hole[] = [0, 1, 2].map((i) => ({ x: W - 7.6, y: F * (i + 1) + 0.55, w: 7, h: 2.1 }));
    k.sideWall('wall', -W, W, base, wallTop, x3 - 0.12, 0.24, ends);
    for (const h of ends) window(x3 - 0.2, h.y, h.w, h.h, h.x + h.w / 2, 'glass', P / 2, 5, 2, 'beam');
    window(x3 + 0.02, 0, 1.6, 2.1, W - 4.6, 'dark', P / 2, 2, 1, 'steel');
    window(x3 + 0.02, 1.9, 0.9, 0.5, W - 2.4, 'dark', P / 2, 2, 1, 'steel');
    // 已封起的窗，只留淺淺的窗框
    for (let i = 0; i < 4; i++) for (let f = 1; f < 4; f++) k.box('white', [x3 - 0.02, F * f + 0.7, -W + 1.6 + i * 2.7], [x3 + 0.05, F * f + 2.4, -W + 2.8 + i * 2.7], 0.88);
    // 海側：只有東北端兩個開間看得到
    const sea: Hole[] = [];
    const cell = (a: number, c: number, y: number, h: number, panes: number, rows: number, glass = 'glass') => { sea.push({ x: a, y, w: c - a, h }); window((a + c) / 2, y, c - a, h, W - 0.2, glass, 0, panes, rows, 'beam'); };
    const m = x3 - 9.3;
    cell(m + 0.4, x3 - 1, F * 3 + 0.35, 2.4, 6, 2);
    cell(m - 9.4, m - 0.5, F * 3 + 0.35, 2.4, 6, 2);
    cell(m + 0.4, m + 3, F + 2.7, 2.6, 2, 2); cell(m + 0.4, m + 3, F + 0.7, 1.6, 2, 1, 'dark');
    cell(m + 3.5, x3 - 1, F * 2 + 1.7, 1, 3, 1); cell(m + 3.5, x3 - 1, F + 1.1, 2.9, 2, 2);
    cell(m - 9.4, m - 0.5, F * 2 - 0.4, 2.7, 4, 2);
    cell(m - 9.4, m - 0.5, F + 0.55, 0.6, 6, 1); cell(m - 9.4, m - 0.5, 0.6, 2.6, 4, 1, 'dark');
    k.wall('wall', x2, x3, base, wallTop, W - 0.12, 0.24, sea);
    k.wall('wall', x2, x3, base, wallTop, -W + 0.12, 0.24);
    k.box('pale', [x2, base, -W + 0.6], [x3 - 0.6, top - 1.8, W - 0.6], 0.72);
    const [a0, a1, c0, c1] = [x2 + 0.6, x3 - endIn, -W + backIn, W - seaIn];
    k.box('roof', [x2, top - 0.3, c1], [x3 - 0.2, top, W - 0.2]);
    k.box('roof', [a1, top - 0.3, -W + 0.2], [x3 - 0.2, top, c1]);
    k.box('roof', [x2, top - 0.3, -W + 0.2], [a1, top, c0]);
    k.box('concrete', [a0, top - 1.8, c1 - 0.1], [a1 + 0.1, top + 0.75, c1 + 0.12]);
    k.box('concrete', [a1 - 0.1, top - 1.8, c0], [a1 + 0.12, top + 0.75, c1]);
    k.box('concrete', [a0, top - 1.8, c0 - 0.12], [a1, top + 0.5, c0 + 0.1]);
    k.add('tin', gable(c0 + 0.1, c1 - 0.1, top - 1.3, top + 0.5, a0, a1 - 0.1));
    { const zc = (c0 + c1) / 2, half = (c1 - c0 - 0.2) / 2, w = 1.6, y = top + 0.5 - (1.8 * w) / half; k.add('sky', gable(zc - w, zc + w, y + 0.13, top + 0.63, a0 + 0.3, a1 - 0.5, 0.08)); if (fine) for (let x = a0 + 0.4; x < a1 - 0.5; x += 1.5) k.add('white', gable(zc - w, zc + w, y + 0.2, top + 0.7, x, x + 0.09, 0.05)); }
    for (const [x, z] of [[x3 - 1.8, -W + 1.6], [x3 - 1.8, -W + 3.9], [x2 + 1.4, -W + 0.9]] as const) { k.part('tank', 'steelLight', () => new THREE.CylinderGeometry(0.85, 0.85, 1.5, 18).translate(0, 1.2, 0), x, top, z); k.part('tankTop', 'steelLight', () => new THREE.ConeGeometry(0.85, 0.45, 18).translate(0, 2.17, 0), x, top, z); }

    // ---- 較高的一段：海側平頂有女兒牆，其餘為單斜屋頂 ----
    const zs = W - 6, slopeLow = high - 1.1;
    k.box('wall', [x1, base, zs], [x2, high - 0.7, W]);
    for (const [p, q] of [[[x1, zs], [x2, zs + 0.2]], [[x1, W - 0.2], [x2, W]], [[x1, zs], [x1 + 0.2, W]], [[x2 - 0.2, zs], [x2, W]]] as const) k.box('wall', [p[0], high - 0.8, p[1]], [q[0], high, q[1]]);
    k.add('wall', slope([[-zs, base], [W, base], [W, slopeLow], [-zs, high]], x2 - x1).rotateY(P / 2).translate((x1 + x2) / 2, 0, 0));
    k.add('pale', slope([[-zs, high], [W + 0.4, slopeLow - 0.03], [W + 0.4, slopeLow + 0.1], [-zs, high + 0.13]], x2 - x1 + 0.6).rotateY(P / 2).translate((x1 + x2) / 2, 0, 0));
    // 面向東北段屋頂的門
    window(x2 + 0.04, top + 0.02, 2, 1.9, zs + 1.6, 'dark', P / 2, 2, 1, 'steel');
    window(x2 + 0.04, top + 0.05, 2.8, 2, -0.5, 'louver', P / 2, 1, 1, 'steel');
    // 面向游泳池側的兩扇小窗與海側內凹牆面
    for (const z of [-W + 4.2, 1.2]) window(x1 - 0.04, high - 3.1, 1.6, 1.25, z, 'dark', P / 2, 2, 1, 'steel');
    k.box('white', [x1 - 0.04, high - 4.6, zs + 1], [x1 + 0.1, high - 1.6, W - 1], 0.86);

    // ---- 游泳池側的灰色鐵皮屋 ----
    k.add('tin', slope([[-W, base], [W, base], [W, eave], [0, ridge], [-W, eave]], x1 - x0).rotateY(P / 2).translate((x0 + x1) / 2, 0, 0), 0.94);
    k.add('tin', gable(-W - 0.4, W + 0.4, eave - 0.05, ridge + 0.02, x0 - 0.2, x1, 0.12));
    k.add('tin', slope([[-2.4, ridge - 1.2], [2.4, ridge - 1.2], [2.4, ridge + 0.5], [0, ridge + 1.3], [-2.4, ridge + 0.5]], (x1 - x0) * 0.55).rotateY(P / 2).translate(x1 - (x1 - x0) * 0.275, 0, 0), 0.9);
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = make(false);
  lod.addLevel(make(true), 0);
  lod.addLevel(far, 150, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
