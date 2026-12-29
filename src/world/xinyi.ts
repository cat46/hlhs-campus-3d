import * as THREE from 'three';
import type { Building, Point, XinyiDetail } from '../data/campus.ts';
import { haunch, Kit, type Hole, type Shade } from './kit.ts';
import { prism } from './shapes.ts';
import { palette, plates, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/**
 * 信義樓。區域座標：X 沿長向（正向為和平樓側），Z 正向為校內走廊側、負向為路側。
 * 高度以 1 樓地板為 0，再依 plinth 抬高。尺寸來自 campus.json，皆為照片與地圖推估。
 */
export function buildXinyi(b: Building, d: XinyiDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const slab = size('slab'), F = size('clearHeight') + slab, top = 4 * F, base = -size('plinth');
  const R = size('length') / 2, L = -R, S = size('depth') / 2, line = S - size('corridorWidth'), hall = L + size('wingLength');
  const n = d.bays, bay = (R - hall) / n, mid = hall + bay * (n / 2), crown = top + size('parapetHeight'), tower = crown + size('towerRise');
  const materials = { ...palette(b.color, '#c9d2d4'), tan: flat('#e2d8c2'), rail: flat('#a7a49d', { roughness: 0.5, metalness: 0.25 }), marble: flat('#dad8d1', { roughness: 0.6 }), dado: flat('#8db9cc'), kerb: flat('#b3b1aa') };

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, slope, rail, flightZ, solarBed } = trim(k, fine, F);
    const under = (y: number): Shade => (_x, yy) => (yy < y ? 0.78 : 1);
    const dim: Shade = (_x, y) => 0.95 - 0.13 * ((((y % F) + F) % F) / F);

    // ---- 樓板、走廊與懸挑梁 ----
    k.box('marble', [L, base, line - 0.1], [R, 0, S], 0.96);
    k.box('kerb', [L, base, S], [R, base + 0.16, S + 0.5]);
    for (let f = 1; f <= 4; f++) {
      const y = F * f;
      k.box('white', [L, y - slab, line], [R, y, S - 0.02], under(y - 0.1));
      k.box('white', [hall, y - slab, -S], [R, y, line], 0.9);
      if (f < 4) k.box('marble', [L + 0.05, y, line], [R - 0.05, y + 0.02, S - 0.1], 0.96);
      if (fine) for (let i = 0; i <= n; i++) k.part('cantilever', 'white', () => slope([[0, 0], [S - line, 0], [S - line, -0.24], [0, -0.5]], 0.3).rotateY(-P / 2), hall + bay * i, y - slab, line, 0);
      // 校內側的磁磚梁帶、短柱與欄杆
      k.box('tan', [L, y - 0.5, S - 0.16], [R, y + (f < 4 ? 0.16 : 0.3), S + 0.06], under(y - 0.42));
      if (f === 4) continue;
      const spans: [number, number][] = [[L + 0.5, hall - 0.4], [hall + 1.7, mid - 1.7], [mid + 1.7, R - 0.4]];
      for (const [a, c] of spans) {
        // 天橋與忠孝樓連廊的出入口留空
        const gaps = f === 1 ? [d.steps, d.link].filter(([g0, g1]) => g0 >= a - 0.3 && g1 <= c + 0.3) : [];
        const cuts = [a, ...gaps.flat(), c];
        for (let j = 0; j < cuts.length; j += 2) {
          const [p, q] = [cuts[j]!, cuts[j + 1]!], m = Math.max(1, Math.round((q - p) / bay));
          if (q - p < 0.3) continue;
          for (let i = 0; i <= m; i++) k.part('newel', 'tan', () => new THREE.BoxGeometry(0.3, 1.15, 0.24).translate(0, 0.575, 0), p + ((q - p) * i) / m, y, S - 0.05);
          for (let i = 0; i < m; i++) rail(p + ((q - p) * i) / m + 0.15, S - 0.05, p + ((q - p) * (i + 1)) / m - 0.15, S - 0.05, y + 0.08);
        }
      }
    }
    // 三支通高壁柱與兩側洗手台
    for (const x of [hall, mid, R - 0.05]) {
      k.box('tan', [x - 0.35, base, S - 0.3], [x + 0.35, top, S + 0.4]);
      k.box('steel', [x - 0.09, base, S + 0.4], [x + 0.09, top + 0.2, S + 0.56]);
      for (let f = 0; f < 4; f++) for (const s of [-1, 1]) {
        if (x > R - 1 && s > 0) continue;
        const [p, q] = [x + s * 0.35, x + s * 1.75];
        k.box('tan', [Math.min(p, q), F * f + (f ? 0.72 : 0.35), S - 0.35], [Math.max(p, q), F * f + (f ? 1.28 : 0.95), S + 0.3]);
      }
    }
    k.box('tan', [L, base, S - 0.6], [L + 0.6, top, S]);

    // ---- 走廊牆：兩公尺一支壁柱，中間為高窗或門 ----
    const cell = bay / 2;
    for (let f = 0; f < 4; f++) {
      const y = F * f, holes: Hole[] = [];
      for (let i = 0; i < n * 2; i++) {
        const m = hall + cell * (i + 0.5), door = i % 8 === 1 || i % 8 === 6;
        if (door) {
          holes.push({ x: m - 0.55, y: y + 0.02, w: 1.1, h: 2.87 });
          k.part('xdoor', 'louver', () => new THREE.BoxGeometry(1.1, 2.2, 0.06), m, y + 1.12, line);
          window(m, y + 2.24, 1.1, 0.68, line, 'glass', 0, 1, 1, 'steel');
        } else {
          holes.push({ x: m - 0.65, y: y + 0.85, w: 1.3, h: 2.04 });
          window(m, y + 0.85, 1.3, 2.07, line, 'glass', 0, 2, 3, 'steel');
        }
      }
      k.wall('tan', hall, R, y, y + F - slab + 0.04, line, 0.2, holes, dim);
      for (let i = 0; i <= n * 2; i++) k.part('pier', 'tan', () => new THREE.BoxGeometry(0.5, F - slab, 0.36).translate(0, (F - slab) / 2, 0), hall + cell * i, y, line + 0.2);
    }

    // ---- 西北端樓梯間 ----
    const wall = hall - 0.12, foot = line - 0.1, back = foot - 3.3, w1 = wall - 0.15, w0 = w1 - 2.5, v1 = w0 - 0.2, v0 = v1 - 2.5;
    k.box('white', [wall, base, -S], [hall + 0.05, top, line + 0.1], 0.92);
    k.box('tan', [wall - 0.08, base, line - 0.05], [hall + 0.1, top, line + 0.36]);
    k.box('white', [L + 0.2, base, -S], [v0, top, foot], 0.9);
    for (let f = 0; f < 4; f++) {
      const y = F * f;
      if (f < 3) {
        flightZ(foot, -1, y, w0, w1);
        flightZ(back, 1, y + F / 2, v0, v1);
        k.box('terrazzo', [v0, y + F / 2 - 0.3, -S + 0.1], [w1, y + F / 2, back], 0.94);
        // 梯段底板
        k.add('white', slope([[-foot, y - 0.02], [-back, y + F / 2 - 0.3], [-back, y + F / 2 - 0.5], [-foot, y - 0.25]], 2.5).rotateY(P / 2).translate((w0 + w1) / 2, 0, 0), 0.85);
        k.add('white', slope([[-foot, y + F - 0.3], [-back, y + F / 2 - 0.3], [-back, y + F / 2 - 0.5], [-foot, y + F - 0.55]], 2.5).rotateY(P / 2).translate((v0 + v1) / 2, 0, 0), 0.85);
        rail(w0 + 0.08, foot, w0 + 0.08, back, y + 0.1, y + F / 2);
        rail(v1 - 0.08, back, v1 - 0.08, foot, y + F / 2 + 0.1, y + F);
        // 牆上水藍色腰帶，隨樓梯抬升
        k.add('dado', slope([[-foot, y], [-back, y + F / 2], [S, y + F / 2], [S, y + F / 2 + 1.3], [-back, y + F / 2 + 1.3], [-foot, y + 1.3]], 0.03).rotateY(P / 2).translate(w1 + 0.12, 0, 0), 0.95);
        k.box('steel', [w1 + 0.02, y + F / 2 + 0.9, -S + 0.3], [w1 + 0.08, y + F / 2 + 0.95, back]);
        k.add('steel', slope([[-foot, y + 0.95], [-back, y + F / 2 + 0.95], [-back, y + F / 2 + 0.9], [-foot, y + 0.9]], 0.05).rotateY(P / 2).translate(w1 + 0.05, 0, 0));
      } else rail(v0, foot, v1, foot, y);
    }
    // 路側高塔：各層半高處的橫長窗與遮簷
    const strips: Hole[] = [];
    for (let f = 0; f < 4; f++) for (const s of [0, 1]) {
      const m = L + 2.2 + s * 3.6, y = F * f + (f ? F / 2 + 1.05 : 2.4);
      strips.push({ x: m - 1.35, y, w: 2.7, h: f ? 0.75 : 0.65 });
      window(m, y, 2.7, f ? 0.75 : 0.65, -S - 0.2, f ? 'glass' : 'curtain', 0, f ? 2 : 10, 1, f ? 'steel' : 'white');
      if (f) k.box('tan', [m - 1.65, y + 0.78, -S - 0.8], [m + 1.65, y + 0.92, -S - 0.2]);
    }
    k.wall('tan', L, hall, base, tower, -S - 0.2, 0.24, strips);
    k.box('tan', [L, top, -S - 0.2], [hall, tower, -S + 3.2]);
    k.box('roof', [L + 0.3, tower, -S + 0.1], [hall - 0.3, tower + 0.06, -S + 2.9]);
    k.sideWall('tan', -S - 0.2, line, base, top, L + 0.1, 0.24, [{ x: -S + 1.2, y: 2.4, w: 2.2, h: 0.65 }]);
    window(L + 0.1, 2.4, 2.2, 0.65, -S + 2.3, 'curtain', P / 2, 8);
    for (const z of [-S, -S + 4.4, line]) k.box('tan', [L - 0.2, base, z - 0.3], [L + 0.1, top, z + 0.3]);

    // ---- 路側立面：柱列、雙窗、橫向遮陽板 ----
    for (let f = 0; f < 4; f++) {
      const y = F * f, holes: Hole[] = [];
      for (let i = 0; i < n * 2; i++) {
        const m = hall + cell * (i + 0.5);
        holes.push({ x: m - 0.68, y: y + 0.95, w: 1.36, h: 1.2 }, { x: m - 0.68, y: y + 2.35, w: 1.36, h: 0.55 });
        window(m, y + 0.95, 1.36, 1.2, -S, 'glass', 0, 2, 2, 'steel');
        window(m, y + 2.35, 1.36, 0.55, -S, 'glass', 0, 2, 1, 'steel');
      }
      k.wall('tan', hall, R, f ? y : base, y + F, -S, 0.22, holes);
      k.box('white', [hall, y + 2.18, -S - 0.55], [R, y + 2.32, -S - 0.08], under(y + 2.25));
      k.box('tan', [hall, y + F - 0.1, -S - 0.95], [R + 0.1, y + F + 0.1, -S - 0.08], under(y + F - 0.05));
    }
    for (let i = 0; i <= n; i++) k.box('tan', [hall + bay * i - 0.28, base, -S - 0.62], [hall + bay * i + 0.28, top, -S - 0.05]);
    // 東南端牆：走廊保留通往和平樓的開口
    k.sideWall('tan', -S - 0.1, line + 0.1, base, top, R - 0.1, 0.24);

    // ---- 女兒牆：鏤空格與中央樓名 ----
    const frame = (x0: number, x1: number, z: number) => {
      k.box('tan', [x0, top + 0.1, z - 0.14], [x1, top + 0.42, z + 0.14]);
      k.box('concrete', [x0, crown - 0.26, z - 0.2], [x1, crown, z + 0.2]);
      const m = Math.max(1, Math.round((x1 - x0) / bay));
      for (let i = 0; i <= m; i++) k.part('crownPost', 'tan', () => new THREE.BoxGeometry(0.32, crown - top - 0.6, 0.26).translate(0, (crown - top - 0.6) / 2, 0), x0 + ((x1 - x0) * i) / m, top + 0.38, z);
      k.box('concrete', [x0, top + 0.72, z - 0.05], [x1, top + 0.84, z + 0.05]);
    };
    frame(L + 0.2, mid - bay, S - 0.1);
    frame(mid + bay, R - 0.2, S - 0.1);
    frame(hall, R - 0.2, -S - 0.5);
    k.box('tan', [mid - bay, top + 0.1, S - 0.28], [mid + bay, crown + 0.02, S + 0.08]);
    k.box('roof', [L + 0.2, top, -S], [R - 0.2, top + 0.08, S - 0.3]);
    k.box('accent', [L + 0.05, crown, S - 0.3], [R - 0.05, crown + 0.07, S + 0.08]);
    // 兩排單斜太陽能板，中間留走道；樓梯塔外側另有一小排
    solarBed(hall + 2, R - 0.8, S - 3.2, S - 0.2, top + 1.7, top + 2.15, top);
    solarBed(hall + 9, R - 4, -S + 0.2, -S + 3.4, top + 1.5, top + 1.95, top);

    // ---- 2 樓平台天橋：由樓梯間三階而上，直達圖書館舊館 2 樓 ----
    const rise = size('deckRise'), y = F + rise, [s0, s1] = d.steps, zs = S + 1.1;
    for (let i = 0; i < 3; i++) k.box('terrazzo', [s0, F - 0.4, S + 0.35 * i - 0.02], [s1, F + (rise * (i + 1)) / 3, S + 0.35 * (i + 1)]);
    const right: Point[] = d.deck.right, left: Point[] = d.deck.left;
    const shape = [...right, ...[...left].reverse()].map(([x, z]): Point => [x, -z]);
    k.add('tan', prism(shape, y - 0.75, y), under(y - 0.6));
    k.add('marble', prism(shape, y, y + 0.02), 0.96);
    for (const side of [right, left]) side.slice(1).forEach(([x1, z1], i) => {
      if (side === left && i >= d.deck.leftRails) return;
      const [x0, z0] = side[i]!, len = Math.hypot(x1 - x0, z1 - z0), u = [(x1 - x0) / len, (z1 - z0) / len] as const, turn = -Math.atan2(z1 - z0, x1 - x0);
      rail(x0 + u[0] * 0.15, z0 + u[1] * 0.15, x1 - u[0] * 0.15, z1 - u[1] * 0.15, y + 0.05);
      if (i || z0 > zs + 0.2) k.part('newel', 'tan', () => new THREE.BoxGeometry(0.3, 1.15, 0.24).translate(0, 0.575, 0), x0, y, z0, turn);
    });
    for (const [x, z, turn] of d.deck.columns) {
      k.part('deckColumn', 'tan', () => new THREE.BoxGeometry(0.7, y - 0.7 - base, 0.7).translate(0, (y - 0.7 - base) / 2, 0), x, base, z, turn);
      if (fine) for (const s of [0, P]) k.part('deckArch', 'tan', () => haunch(0.7, 0.6).translate(0.33, 0, 0), x, y - 0.72, z, turn + s);
    }
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    k.box('tan', [L, base, -S], [R, top, line]);
    for (let f = 1; f <= 4; f++) k.box('tan', [L, F * f - 0.5, line], [R, F * f + (f < 4 ? 0.7 : 0.3), S]);
    k.box('tan', [L, top, -S], [hall, tower, -S + 3.2]);
    k.box('accent', [L, crown - 0.1, S - 0.3], [R, crown + 0.07, S]);
    k.box('roof', [L, top, -S], [R, top + 0.08, S]);
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = mass(), near = make(true), sign = plates('信義樓', mid, (top + crown) / 2 + 0.05, S + 0.1, 0.95, '#e2d8c2');
  sign.rotation.y = 0;
  near.add(sign);
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], -base, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
