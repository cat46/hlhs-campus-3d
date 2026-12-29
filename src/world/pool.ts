import * as THREE from 'three';
import { plinth, type Building, type PoolDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/**
 * 游泳池。區域座標：X 正向為東北（體育館側），負向為西南（網球場側）；Z 負向為藝能大樓側、正向為海側。
 * 波浪屋頂沿 X 分成高低交錯的數段，高低差處是採光窗；西南端另有一道拱形雨棚，再過去是低平的水泥平台。
 * 只有空拍圖，牆面與室內不明，僅以素面示意。
 */
export function buildPool(b: Building, d: PoolDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const H = size('length') / 2, W = size('width') / 2, base = -0.6, eave = size('eaveHeight'), tall = size('crestHeight') - eave, low = size('lowCrestHeight') - eave;
  const foot = size('bowFoot'), rise = size('bowHeight') - foot, reach = size('bowOut');
  const materials = {
    ...palette(b.color), mint: flat('#d3deda', { roughness: 0.6 }), edge: flat('#a3bcc0', { roughness: 0.6 }), screen: flat('#c6c1a8', { roughness: 0.7 }), shade: flat('#6d7674'), slab: rainable(flat('#a3a29c')), rail: flat('#a5a6a3', { roughness: 0.5, metalness: 0.2 }),
  };

  function make(fine: boolean) {
    const k = new Kit(materials), n = fine ? 36 : 14, P = Math.PI, { rail } = trim(k, fine, 3.6);
    /** 屋面高度：兩側平緩、中央隆起 */
    const wave = (z: number, h: number) => { const t = Math.min(1, Math.abs(z) / (W * 0.8)); return eave + h * (0.5 + 0.5 * Math.cos(P * t)) - 0.35 * Math.sin(P * Math.max(0, (Math.abs(z) - W * 0.7) / (W * 0.3))); };
    const bow = (z: number) => foot + rise * (1 - (z / (W + 0.4)) ** 2);
    const zs = (w: number) => Array.from({ length: n + 1 }, (_, i) => -w + (2 * w * i) / n);
    /** 由剖面 [z, y] 沿 X 拉伸 */
    const along = (pts: [number, number][], x0: number, x1: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: x1 - x0, bevelEnabled: false }).rotateY(-P / 2).translate(x1, 0, 0);
    const shell = (f: (z: number) => number, w: number, thick: number, x0: number, x1: number) => along([...zs(w).map((z): [number, number] => [z, f(z) + thick]), ...zs(w).reverse().map((z): [number, number] => [z, f(z)])], x0, x1);

    // ---- 波浪屋頂 ----
    const step = (2 * H) / d.bands;
    for (let i = 0; i < d.bands; i++) {
      const h = i % 2 ? low : tall, x0 = -H + step * i, x1 = x0 + step, lap = i % 2 ? 0 : 0.45, f = (z: number) => wave(z, h);
      k.add('mint', shell(f, W + 0.7, 0.16, x0 - lap, x1 + lap), (_x, y, z) => (y < f(z) + 0.05 ? 0.72 : 1));
      if (i % 2) continue;
      for (const x of [x0 - lap, x1 + lap]) k.add('edge', shell((z) => f(z) - 0.24, W + 0.7, 0.42, x - 0.05, x + 0.05));
      // 高低差之間的採光窗
      for (const [x, open] of [[x0 + 0.1, i > 0], [x1 - 0.1, i < d.bands - 1]] as const) {
        const under = (z: number) => (open ? wave(z, low) : eave - 0.65);
        const inner = open ? W * 0.78 : W, list = Array.from({ length: n + 1 }, (_, j) => -inner + (2 * inner * j) / n);
        k.add(open ? 'dark' : 'screen', along([...list.map((z): [number, number] => [z, f(z) + 0.02]), ...[...list].reverse().map((z): [number, number] => [z, under(z) - (open ? 0.05 : 0)])], x - 0.05, x + 0.05), 0.95);
        if (fine) for (let j = -6; j <= 6; j++) { const z = j * inner / 6.6, a = under(z), c = f(z); if (c - a > 0.25) k.box('steel', [x - 0.09, a, z - 0.05], [x + 0.09, c, z + 0.05]); }
      }
    }
    // ---- 四周：下方素牆、上方半透明浪板 ----
    for (const s of [-1, 1]) {
      k.box('white', [-H, base, s * W - 0.12], [H, 2.6, s * W + 0.12], 0.94);
      k.box('screen', [-H, 2.6, s * W - 0.07], [H, eave - 0.05, s * W + 0.07], (_x, y) => (y > eave - 0.5 ? 0.78 : 0.97));
      const m = fine ? d.bands * 4 : d.bands;
      for (let i = 0; i <= m; i++) k.part('rib', 'edge', () => new THREE.BoxGeometry(0.16, eave - base - 0.1, 0.34).translate(0, (eave + base) / 2, 0), -H + (2 * H * i) / m, 0, s * W);
    }
    k.box('white', [H - 0.12, base, -W], [H + 0.12, eave - 0.3, W], 0.94);
    k.box('slab', [-H, base, -W], [H, 0.06, W], 0.8);
    // 西南端：浪板在上，下方是敞開的暗部
    k.add('screen', along([...zs(W).map((z): [number, number] => [z, eave - 0.05]), ...zs(W).reverse().map((z): [number, number] => [z, Math.min(eave - 0.1, bow(z) - 0.15)])], -H - 0.05, -H + 0.05), 0.95);
    k.box('shade', [-H + 1.6, 0, -W + 0.2], [-H + 1.75, eave - 0.2, W - 0.2], 0.8);

    // ---- 拱形雨棚 ----
    k.add('mint', shell(bow, W + 0.4, 0.18, -H - reach, -H + 0.7), (_x, y, z) => (y < bow(z) + 0.05 ? 0.7 : 1));
    k.add('edge', shell((z) => bow(z) - 0.55, W + 0.4, 0.75, -H - reach - 0.07, -H - reach + 0.05));
    for (const s of [-1, 1]) for (const x of [-H - reach + 0.3, -H]) k.box('steel', [x - 0.1, base, s * (W + 0.2) - 0.1], [x + 0.1, foot, s * (W + 0.2) + 0.1]);

    // ---- 西南側的平台 ----
    const [x0, x1, z0, z1] = d.terrace, y = size('terraceHeight');
    k.box('slab', [x0, y - 0.25, z0], [x1, y, z1]);
    k.box('white', [x0 + 0.05, base, z0 + 0.05], [x1, y - 0.25, z1 - 0.05], 0.88);
    rail(x0 + 0.1, z0 + 0.1, x1, z0 + 0.1, y);
    rail(x0 + 0.1, z1 - 0.1, x1, z1 - 0.1, y);
    rail(x0 + 0.1, z0 + 0.1, x0 + 0.1, z1 - 0.1, y);
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = make(false);
  lod.addLevel(make(true), 0);
  lod.addLevel(far, 170, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
