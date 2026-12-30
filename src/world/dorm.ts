import * as THREE from 'three';
import { plinth, type Building, type DormDetail } from '../data/campus.ts';
import { Kit, type Hole } from './kit.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });
/** x（或 z）為中心，y 為窗台高 */
interface Win { x: number; y: number; w: number; h: number; panes?: number; rows?: number; glass?: string; frame?: string }

/**
 * 學生宿舍五棟的外觀。區域座標：一棟、二棟、餐廳、交誼廳的 X 正向為東北，Z 正向為校區側；三棟的 X 正向為校區側，Z 負向為中庭。
 * 只做照片看得到的外觀；看不到的牆面留素牆。不畫門牌、監視器、水塔與機電設備。
 */
export function buildDorm(b: Building, d: DormDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), up = size('plinth'), base = -up - 0.5, X = size('length') / 2, Z = size('depth') / 2, P = Math.PI;
  const materials = {
    ...palette(b.color), pink: flat('#d2b0a7'), stain: flat('#d3beae'), pebble: flat('#cbc5b7'), grey: flat('#bdbdb8'), tile: flat('#cc9280'), rose: flat('#c99a90'), trimTile: flat('#e9e6de'), red: flat('#ae554a', { roughness: 0.6 }), salmon: flat('#d3ab95', { roughness: 0.6 }),
    mint: flat('#bccfbb', { roughness: 0.6 }), canopy: flat('#6f9b83', { roughness: 0.5, side: THREE.DoubleSide }), unit: flat('#e6e5df', { roughness: 0.6 }), rail: flat('#a5a6a3', { roughness: 0.4, metalness: 0.3 }),
  };

  function make(fine: boolean) {
    const k = new Kit(materials), t = trim(k, fine, F), { window, rail, slope } = t;
    const holes = (list: Win[]): Hole[] => list.map((w) => ({ x: w.x - w.w / 2, y: w.y, w: w.w, h: w.h }));
    const under = (y0: number) => (_x: number, y: number) => (y > y0 ? 0.84 : 1);
    /** 沿 X 的牆與內凹的窗；out 為外側方向 */
    const face = (mat: string, x0: number, x1: number, y0: number, y1: number, z: number, out: 1 | -1, list: Win[] = []) => {
      k.wall(mat, x0, x1, y0, y1, z - out * 0.12, 0.24, holes(list), under(y1 - 0.35));
      for (const w of list) window(w.x, w.y, w.w, w.h, z - out * 0.15, w.glass ?? 'glass', 0, w.panes ?? 2, w.rows ?? 1, w.frame ?? 'white');
    };
    /** 沿 Z 的牆 */
    const side = (mat: string, z0: number, z1: number, y0: number, y1: number, x: number, out: 1 | -1, list: Win[] = []) => {
      k.sideWall(mat, z0, z1, y0, y1, x - out * 0.12, 0.24, holes(list), 1);
      for (const w of list) window(x - out * 0.15, w.y, w.w, w.h, w.x, w.glass ?? 'glass', P / 2, w.panes ?? 2, w.rows ?? 1, w.frame ?? 'white');
    };
    /** 分離式冷氣室外機 */
    const unit = (x: number, y: number, z: number, turn = 0) => { if (fine) { k.part('unit', 'unit', () => new THREE.BoxGeometry(0.86, 0.6, 0.34).translate(0, 0.3, 0), x, y, z, turn); k.part('fan', 'louver', () => new THREE.CylinderGeometry(0.22, 0.22, 0.03, 14).rotateX(P / 2).translate(-0.12, 0.3, 0.18), x, y, z, turn); } };
    /** 百葉門與上方氣窗 */
    const door = (x: number, y: number, z: number, out: 1 | -1) => { k.box('white', [x - 0.5, y, z], [x + 0.5, y + 2.12, z + out * 0.05]); if (fine) for (let i = 0; i < 9; i++) k.part('slat', 'louver', () => new THREE.BoxGeometry(0.62, 0.05, 0.03), x, y + 0.3 + i * 0.2, z + out * 0.07); };
    /** 往中庭傾斜的鐵皮屋頂：z0 側低、z1 側高 */
    const shed = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, floor: number) => {
      const run = Math.hypot(z1 - z0, y1 - y0), tilt = -Math.atan2(y1 - y0, z1 - z0), mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] as const;
      k.add('salmon', new THREE.BoxGeometry(x1 - x0, 0.09, run).rotateX(tilt).translate(...mid));
      for (const [z, y] of [[z0, y0], [z1, y1]] as const) k.box('red', [x0 - 0.05, y - 0.16, z - 0.06], [x1 + 0.05, y + 0.1, z + 0.06]);
      for (const x of [x0, x1]) k.add('red', new THREE.BoxGeometry(0.12, 0.26, run).rotateX(tilt).translate(x, mid[1] - 0.03, mid[2]));
      if (fine) for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.75) k.part(`rib${run.toFixed(2)}`, 'salmon', () => new THREE.BoxGeometry(0.07, 0.06, run).rotateX(tilt), x, mid[1] + 0.06, mid[2]);
      const n = Math.max(1, Math.round((x1 - x0) / 5));
      for (let i = 0; i <= n; i++) {
        const x = x0 + 0.5 + ((x1 - x0 - 1) * i) / n;
        k.add('steel', new THREE.BoxGeometry(0.1, 0.16, run - 0.3).rotateX(tilt).translate(x, mid[1] - 0.16, mid[2]));
        for (const [z, y] of [[z0 + 1, y0], [z1 - 1, y1]] as const) k.box('steel', [x - 0.06, floor, z - 0.06], [x + 0.06, y - 0.1, z + 0.06]);
      }
    };

    if (d.part === 'one') {
      // 主體兩層：x 由 -X 到 xm；東北端是一層的門廳
      const xm = -X + size('mainLength'), zn = -Z + size('setback'), zs = Z - 2.4, roof = F * 2, low = size('hallHeight');
      k.box('dark', [-X + 0.3, base, zn + 0.3], [xm - 0.3, roof, zs - 0.3]);
      const top: Win[] = [{ x: xm - 5.4, y: F + 1, w: 5.8, h: 1.7, panes: 8, rows: 2 }, { x: xm - 11.2, y: F + 1, w: 2.8, h: 1.7, panes: 4, rows: 2 }, { x: xm - 14.6, y: F + 0.7, w: 1.6, h: 2, rows: 3 }, { x: xm - 18.6, y: F + 0.9, w: 1.7, h: 1.8, rows: 2 }, { x: xm - 23.6, y: F + 0.9, w: 1.1, h: 1.8, rows: 2 }];
      const doorX = xm - 14.6;
      const ground: Win[] = [{ x: xm - 4, y: 0.95, w: 2.7, h: 1.45, panes: 4 }, { x: xm - 6.9, y: 0.95, w: 2.7, h: 1.45, panes: 10, frame: 'steel' }, { x: xm - 11.2, y: 0.95, w: 2.8, h: 1.6, panes: 4, rows: 2 }, { x: xm - 18.6, y: 0.8, w: 1.7, h: 1.8, rows: 2 }, { x: xm - 23.6, y: 0.8, w: 1.1, h: 1.8, rows: 2 }];
      k.wall('stain', -X, xm, base, F, zn + 0.12, 0.24, [...holes(ground), { x: doorX - 0.85, y: 0, w: 1.7, h: 2.7 }], under(F - 0.4));
      for (const w of ground) window(w.x, w.y, w.w, w.h, zn + 0.15, 'glass', 0, w.panes ?? 2, w.rows ?? 1, w.frame ?? 'white');
      face('stain', -X, xm, F, roof + 0.95, zn, -1, top);
      // 往室內的無障礙坡道入口
      k.box('white', [doorX - 0.85, 0, zn + 0.2], [doorX - 0.8, 2.7, zn + 1.2], 0.8); k.box('white', [doorX - 0.85, 2.5, zn + 0.1], [doorX + 0.85, 2.7, zn + 0.3]);
      k.box('concrete', [-X, F - 0.55, zn - 0.75], [xm, F + 0.02, zn], (_x, y) => (y < F - 0.3 ? 0.8 : 1));
      for (let i = 0; i < 6; i++) unit(xm - 3 - i * 1.55, F + 0.03, zn - 0.45, P);
      // 高出屋頂的方形煙道
      k.box('grey', [xm - 22.2, base, zn - 0.95], [xm - 20, size('stackHeight') - 0.7, zn + 0.6]);
      for (const x of [xm - 22.1, xm - 20.3]) k.box('grey', [x, size('stackHeight') - 0.8, zn - 0.9], [x + 0.2, size('stackHeight'), zn + 0.5]);
      k.box('concrete', [xm - 22.6, size('stackHeight'), zn - 1.35], [xm - 19.6, size('stackHeight') + 0.16, zn + 0.9]);
      // 校區側：2 樓一整排窗與下方室外機；1 樓被圍牆擋住，只做素牆
      const strip = Array.from({ length: 7 }, (_, i): Win => ({ x: -X + 2.2 + i * 3.35, y: F + 0.95, w: 3, h: 1.6, panes: 4 }));
      face('pink', -X, xm, base, F, zs, 1);
      face('pink', -X, xm, F, roof + 0.7, zs, 1, strip);
      k.box('red', [-X, roof - 0.1, zs], [xm + 0.05, roof + 0.32, zs + 0.45], 0.9);
      k.box('concrete', [-X, F - 0.3, zs], [xm, F + 0.02, zs + 0.7], 0.94);
      for (let i = 0; i < 9; i++) unit(-X + 1.8 + i * 2.6, F + 0.03, zs + 0.4);
      side('pink', zn, zs, base, roof + 0.95, xm, 1, [{ x: zs - 1.6, y: F + 0.95, w: 1.8, h: 1.6 }]);
      side('pink', zn, zs, base, roof + 0.7, -X, -1);
      k.box('roof', [-X, roof - 0.1, zn + 0.1], [xm - 0.1, roof + 0.05, zs - 0.1]);
      shed(-X + 4.6, xm + 0.9, zn - 0.9, zs + 0.9, size('eaveHeight'), size('ridgeHeight'), roof);
      // 東北端門廳：右為方盒，轉角整面窗；中間內凹為門廊
      const bx = X - 4.9, zb = -Z + 0.2, corner: Win = { x: zb + 1.75, y: 1.15, w: 3.1, h: 2.3, panes: 4, rows: 2 };
      k.box('dark', [bx + 0.3, base, zb + 0.4], [X - 0.4, low - 0.5, Z - 0.7]);
      side('pink', zb, Z - 0.4, base, low, X, 1, [corner]);
      side('pink', zb, Z - 0.4, base, low, bx, -1, [{ x: zb + 3.6, y: 0.1, w: 3.4, h: 2.7, panes: 6, rows: 2, frame: 'steel' }]);
      face('pink', bx, X, base, low, zb, -1, [{ x: X - 1.85, y: 1.15, w: 3.1, h: 2.3, panes: 4, rows: 2 }]);
      k.box('white', [X - 3.4, 0.2, zb - 0.05], [X + 0.05, 1.13, zb + 0.15]); k.box('white', [X - 0.15, 0.2, zb - 0.05], [X + 0.05, 1.13, zb + 3.3]);
      k.box('red', [X - 3.4, base, zb - 0.09], [X + 0.09, 0.2, zb + 0.1]); k.box('red', [X - 0.1, base, zb - 0.09], [X + 0.09, 0.2, zb + 3.3]);
      face('pink', xm, X, base, low, Z - 0.4, 1);
      k.box('roof', [xm, low - 0.45, zn + 1.2], [X - 0.2, low - 0.3, Z - 0.6]); k.box('roof', [bx, low - 0.45, zb + 0.2], [X - 0.2, low - 0.3, zn + 1.2]);
      // 門廊地板、台階、短牆與紅色斜屋簷
      k.box('terrazzo', [xm, base, zb + 1.2], [bx, 0, zn + 1.2]);
      for (let i = 0; i < 3; i++) k.box('terrazzo', [xm + 0.6, base, zb + 0.15 + i * 0.35], [bx, -up + (up * (i + 1)) / 4, zb + 1.2], 0.96);
      face('pink', xm, bx, base, low, zn + 1.2, -1);
      k.box('dark', [xm + 1.3, 0.9, zn + 1.14], [bx - 0.9, 2.1, zn + 1.2]);
      k.box('pink', [xm - 5.4, base, zn - 1.1], [xm + 0.5, F - 0.2, zn - 0.85]); k.box('pink', [xm, base, zb], [xm + 0.5, F - 0.2, zn + 1.2]);
      k.add('pink', slope([[xm - 5.4, F - 0.3], [xm + 0.5, F - 0.3], [xm + 0.5, F + 0.35]], 0.25).translate(0, 0, zn - 0.98));
      k.add('red', slope([[xm - 0.2, F + 1.3], [bx + 0.1, low - 0.95], [bx + 0.1, low - 0.8], [xm - 0.2, F + 1.45]], zn + 1.4 - zb + 0.4).translate(0, 0, (zb + zn + 1) / 2));
      k.box('pink', [xm + 0.4, low - 1.3, zb + 0.05], [bx, low - 0.75, zb + 0.35]);
      // 校區側 1 樓外的紅瓦斜簷
      k.add('red', slope([[-Z - 0.2, F - 1.1], [-zs, F + 0.1], [-zs, F + 0.25], [-Z - 0.2, F - 0.95]], xm + 4).rotateY(P / 2).translate(xm - (xm + 4) / 2, 0, 0), 0.95);

      // ---- 往餐廳的弧頂走廊 ----
      const far = zn - size('canopyLength'), h = 2.75;
      const hoop = new THREE.Shape(); hoop.absarc(0, 0, 1.25, 0, P, false); hoop.absarc(0, 0, 1.19, P, 0, true);
      k.add('canopy', new THREE.ExtrudeGeometry(hoop, { depth: zn - far, bevelEnabled: false, curveSegments: 10 }).scale(1, 0.62, 1).translate(doorX, h, far));
      const n = 5;
      for (let i = 0; i <= n; i++) {
        const z = far + 0.2 + ((zn - far - 0.9) * i) / n;
        k.add('steel', new THREE.TorusGeometry(1.25, 0.045, 5, 12, P).scale(1, 0.62, 1).translate(doorX, h, z));
        k.box('steel', [doorX - 1.25, h - 0.05, z - 0.04], [doorX + 1.25, h + 0.05, z + 0.04]);
        if (i < n) for (const x of [-1.2, 1.2]) k.box('steel', [doorX + x - 0.06, base, z - 0.06], [doorX + x + 0.06, h, z + 0.06]);
      }
      for (const x of [-1.25, 1.25]) k.box('steel', [doorX + x - 0.05, h - 0.08, far], [doorX + x + 0.05, h + 0.08, zn - 0.05]);

      // ---- 基地兩側的矮牆與欄杆 ----
      for (const [z, x0, x1] of d.walls ?? []) {
        k.box('concrete', [x0, -1.2, z - 0.15], [x1, 0.65, z + 0.15]);
        for (const y of [0.85, 1.75]) k.box('rail', [x0, y, z - 0.025], [x1, y + 0.05, z + 0.025]);
        if (fine) for (let x = x0 + 0.1; x < x1; x += 0.24) k.part('picket', 'rail', () => new THREE.BoxGeometry(0.03, 1.35, 0.03).translate(0, 1.3, 0), x, 0, z);
      }
    }

    if (d.part === 'two') {
      const roof = F * 2, xs = size('galleryLength'), xg = X - xs, xw = xg - size('stairWidth'), back = -Z + size('corridorWidth');
      k.box('dark', [-X + 0.3, base, -Z + 0.35], [xw - 0.3, roof, Z - 0.35]); k.box('dark', [xg, base, back + 0.3], [X - 0.2, roof, Z - 0.35]);
      // 西南段：洗石子牆，成對的窄長窗
      const at = [0.75, 2.6, 4, 5.9, 7.3, 9.2, 10.6].map((v) => xw - v).filter((x) => x > -X + 0.6);
      const narrow = (y: number, h: number) => at.map((x): Win => ({ x, y, w: 0.85, h, rows: 2, glass: 'dark', frame: 'beam' }));
      for (const [z, out] of [[-Z, -1], [Z, 1]] as const) {
        face('pebble', -X, xw, base, F, z, out, narrow(0.95, 1.9)); face('pebble', -X, xw, F, roof, z, out, narrow(F + 0.95, 1.9));
        for (const x of at) unit(x, F + 0.12, z + out * 0.3, out > 0 ? 0 : P);
        k.box('white', [-X - 0.4, roof - 0.02, Math.min(z - 0.3, z + out * 0.95)], [xw + 0.4, roof + 0.2, Math.max(z + 0.3, z + out * 0.95)], 0.9);
      }
      side('pebble', -Z, Z, base, roof, -X, -1);
      // 中段：樓梯間與 1 樓通道
      const pass = xw + 1.1;
      k.wall('trimTile', xw, xg, base, F - 0.1, -Z + 0.12, 0.24, [{ x: xw + 0.15, y: 0, w: 0.95, h: 2.7 }]);
      k.box('grey', [xw, F - 0.1, -Z - 0.05], [xg, F + 0.35, -Z + 0.3]); k.box('white', [xw, roof - 0.75, -Z - 0.1], [xg, roof + 0.2, -Z + 0.3]);
      for (const x of [xw + 0.1, pass + 0.25, xg - 0.1]) k.box('trimTile', [x - 0.14, F, -Z], [x + 0.14, roof, -Z + 0.28]);
      k.box('terrazzo', [xw, F - 0.15, -Z + 0.2], [xg, F, back + 1.4]); face('white', xw, xg, F, roof, back + 1.4, -1); k.box('white', [pass, base, -Z + 0.3], [pass + 0.1, F - 0.15, Z - 0.3], 0.8);
      rail(xw + 0.2, -Z + 0.12, xg - 0.2, -Z + 0.12, F + 0.1);
      if (fine) t.flight(xg - 0.2, -1, F, -Z + 1.6, back + 1.2);
      // 東北段：外走廊
      face('white', xg, X, base, F, back, -1); face('white', xg, X, F, roof, back, -1);
      k.box('terrazzo', [xg, base, -Z], [X, 0, back]);
      k.box('pebble', [xg, F - 0.35, -Z - 0.05], [X, F + 0.12, -Z + 0.2]); k.box('white', [xg, F - 0.2, -Z + 0.2], [X, F, back], 0.86); k.box('white', [xg, roof - 0.15, -Z - 0.5], [X, roof + 0.2, back], 0.9);
      rail(xg + 0.1, -Z + 0.08, X - 0.1, -Z + 0.08, F + 0.1);
      const bay = xs / 3;
      for (let i = 0; i < 3; i++) for (let f = 0; f < 2; f++) {
        const x = xg + bay * (i + 0.5);
        door(x, f * F, back, -1);
        window(x, f * F + 2.25, bay - 0.7, 0.55, back - 0.02, 'dark', 0, 5, 1);
        k.box('white', [xg + bay * i - 0.15, f * F, back - 0.22], [xg + bay * i + 0.15, (f + 1) * F - 0.15, back]);
      }
      // 校區側的東北段
      face('stain', xw, X, base, F, Z, 1); face('stain', xw, X, F, roof + 0.5, Z, 1, [{ x: xw + 2, y: F + 0.9, w: 3, h: 1.8, panes: 2 }, { x: xg + 2.2, y: F + 1, w: 2.6, h: 1.5, panes: 4 }, { x: xg + 5.6, y: F + 1, w: 2.6, h: 1.5, panes: 4 }]);
      side('stain', back, Z, base, roof + 0.4, X, 1);
      k.box('roof', [-X, roof - 0.1, -Z + 0.2], [X, roof + 0.08, Z - 0.2]);
      shed(-X - 0.9, X + 2.6, -Z - 1.4, Z + 1.2, size('eaveHeight'), size('ridgeHeight'), roof);
      // 西南端的鋼梯
      const n = 17, z0 = -1.4, run = 0.27;
      for (let i = 0; i < n; i++) k.box('steel', [-X - 1.3, (F * (i + 1)) / n - 0.05, z0 + i * run], [-X - 0.25, (F * (i + 1)) / n, z0 + (i + 1) * run]);
      const z1 = z0 + n * run;
      k.box('steel', [-X - 1.35, F - 0.08, z1], [-X, F, Z]);
      for (const x of [-X - 1.35, -X - 0.2]) k.add('steel', slope([[-z1, F - 0.3], [-z0, -0.3], [-z0, 0], [-z1, F]], 0.06).rotateY(P / 2).translate(x, 0, 0));
      rail(-X - 1.35, z0, -X - 1.35, z1, 0, F); rail(-X - 1.35, z1, -X - 1.35, Z, F);
      for (const z of [z1, Z - 0.1]) k.box('steel', [-X - 1.4, base, z - 0.05], [-X - 1.3, F, z + 0.05]);
      window(-X - 0.02, F, 1, 2.1, (z1 + Z) / 2, 'louver', P / 2, 1, 1, 'steel');
    }

    if (d.part === 'three') {
      const n = b.floors.value, roof = F * n, zn = -Z + size('towerReach'), wall = zn + size('corridorWidth'), tw = size('towerWidth') / 2, p = size('bay'), m = Math.round((X * 2) / p), pw = (X * 2) / m;
      k.box('dark', [-X + 0.3, base, wall + 0.35], [X - 0.3, roof, Z - 0.35]);
      side('grey', zn, Z, base, roof, -X, -1);
      // 校區側端牆：依空拍圖，每層三扇小窗
      side('grey', zn, Z, base, roof, X, 1, [0, 1, 2].flatMap((f) => [-0.5, 3.6, 7.7].map((z): Win => ({ x: z + zn + 6.2, y: f * F + 1.1, w: 1.5, h: 1.3, glass: 'dark' }))));
      const frame = (x0: number, x1: number, y: number, z: number) => {
        // 混凝土欄杆：短柱與兩道橫桿
        for (const h of [0.35, 0.85]) k.box('concrete', [x0, y + h, z - 0.09], [x1, y + h + 0.18, z + 0.09]);
        const q = Math.max(1, Math.round((x1 - x0) / 2.1));
        for (let i = 0; i <= q; i++) k.part('stub', 'concrete', () => new THREE.BoxGeometry(0.24, 1.1, 0.24).translate(0, 0.55, 0), x0 + ((x1 - x0) * i) / q, y, z);
      };
      for (let f = 0; f < n; f++) {
        const y = f * F;
        // 中庭側：外走廊、門與高窗
        face('grey', -X, X, f ? y : base, y + F, wall, -1);
        k.box(f ? 'white' : 'terrazzo', [-X, y - 0.18, zn], [X, y, wall], f ? 0.88 : 1);
        if (f) { k.box('concrete', [-X, y - 0.5, zn - 0.12], [X, y + 0.05, zn + 0.14]); frame(-X, -tw, y + 0.05, zn); frame(tw, X, y + 0.05, zn); }
        for (let i = 0; i < m; i++) {
          const x = -X + pw * (i + 0.5);
          k.part('pier', 'grey', () => new THREE.BoxGeometry(0.4, F, 0.35).translate(0, F / 2, 0), x - pw / 2 + (i ? 0 : 0.2), y, wall - 0.17);
          if (fine) k.part('corbel', 'white', () => slope([[0, 0], [-1.5, 0], [-1.5, -0.18], [0, -0.55]], 0.26).rotateY(-P / 2), x - pw / 2 + (i ? 0 : 0.2), y + F - 0.18, wall);
          if (Math.abs(x) < tw) continue;
          door(x - 0.3, y, wall, -1);
          window(x + (f ? 0 : -0.3), y + 2.3, f ? pw - 0.8 : 1.1, 0.62, wall - 0.03, 'dark', 0, f ? 4 : 2, 1);
          if (f && fine) k.box('rose', [x + 0.55, y + 0.3, zn + 0.1], [x + 1.5, y + 0.95, zn + 0.16]);
        }
        // 背面：每層水平遮陽板，壁柱之間成對的窗；最外側開間為素牆
        const back: Win[] = [];
        for (let i = 0; i < m; i++) {
          const x = -X + pw * (i + 0.5);
          k.box('pebble', [x - pw / 2, y - (f ? 0 : up + 0.5), Z], [x - pw / 2 + 0.42, y + F - 0.15, Z + 0.28]);
          if (i === 0 || i === m - 1) { if (f === 1) unit(x + 0.5, y + 0.15, Z + 0.55); continue; }
          for (const s of [-0.68, 0.88]) back.push({ x: x + s * 0.95 + 0.1, y: y + 0.55, w: 1.12, h: 2.05, rows: 2, glass: 'dark', frame: 'beam' });
          if (f) unit(x - 0.4, y + 0.15, Z + 0.62);
        }
        k.box('pebble', [X - 0.42, y - (f ? 0 : up + 0.5), Z], [X, y + F - 0.15, Z + 0.28]);
        face('pebble', -X, X, f ? y : base, y + F, Z, 1, back);
        k.box('concrete', [-X, y + F - 0.12, Z - 0.1], [X + 0.1, y + F + 0.12, Z + (f === n - 1 ? 1.35 : 1)], (_x, yy) => (yy < y + F ? 0.86 : 1));
      }
      k.box('concrete', [-X - 0.15, roof - 0.35, zn - 0.45], [X + 0.15, roof + 0.05, Z + 0.1], (_x, y) => (y < roof - 0.1 ? 0.82 : 1));
      k.box('roof', [-X, roof, zn - 0.2], [X, roof + 0.08, Z]);
      frame(-X, -tw, roof + 0.05, zn - 0.3); frame(tw, X, roof + 0.05, zn - 0.3);
      k.warp = new THREE.Matrix4().makeRotationY(P / 2); // 端部欄杆沿 Z
      for (const x of [-X, X]) frame(-Z, 0.3 - zn, roof + 0.05, x);
      k.warp = undefined;
      // 樓梯塔：下半實牆，2 樓以上開口，頂端是四柱涼亭
      const cap = size('towerHeight');
      for (const x of [-tw, tw]) side('grey', -Z, zn, base, roof + 0.3, x, x < 0 ? -1 : 1);
      k.wall('grey', -tw, tw, base, roof + 0.3, -Z + 0.12, 0.24, [1, 2].map((f) => ({ x: -tw + 0.45, y: f * F - 0.1, w: tw * 2 - 0.9, h: 2 })));
      k.box('dark', [-tw + 0.3, base, zn - 0.6], [tw - 0.3, roof, zn - 0.4], 0.8);
      k.box('roof', [-tw, roof + 0.2, -Z], [tw, roof + 0.3, zn]);
      for (const x of [-tw + 0.2, tw - 0.2]) for (const z of [-Z + 0.2, zn - 0.6]) k.box('grey', [x - 0.2, roof + 0.3, z - 0.2], [x + 0.2, cap, z + 0.2]);
      k.box('concrete', [-tw - 0.6, cap, -Z - 0.6], [tw + 0.6, cap + 0.45, zn + 0.2]);
    }

    if (d.part === 'dining') {
      const n = b.floors.value, roof = F * n, w = Z - size('balconyDepth'), endBay = size('endBay'), p = (X * 2 - endBay * 2) / 8, lines = [-X, ...Array.from({ length: 9 }, (_, i) => -X + endBay + p * i), X], e = size('eaveReach'), fh = size('fasciaHeight');
      k.box('dark', [-X + 0.35, base, -w + 0.35], [X - 0.35, roof, w - 0.35]);
      for (const out of [1, -1] as const) for (let f = 0; f < n; f++) {
        const y = f * F, list: Win[] = [];
        for (let i = 1; i < 9; i++) {
          const x = (lines[i]! + lines[i + 1]!) / 2, isDoor = [1, 5, 8].includes(out > 0 ? 9 - i : 9 - i);
          if (isDoor && !f && out > 0) list.push({ x, y: 0, w: 2, h: 2.85, panes: 2, rows: 3, glass: 'dark' });
          else if (isDoor) { list.push({ x, y: y + 1.45, w: 1.9, h: 1.25, panes: 2 }); if (f) k.box('trimTile', [x - 0.95, y + 0.3, w * out - 0.03], [x + 0.95, y + 1.45, w * out + 0.03]); }
          else list.push({ x, y: y + 0.95, w: p - 0.75, h: 1.85, panes: 4, rows: 2 });
        }
        face('tile', -X, X, f ? y : base, y + F, w * out, out, list);
        for (const x of lines) {
          const c = Math.max(-X + 0.32, Math.min(X - 0.32, x));
          k.box('trimTile', [c - 0.32, f ? y : base, out * (w - 0.05)], [c + 0.32, y + F, out * (w + 0.34)]);
          if (fine) k.part(`bracket${out}`, 'trimTile', () => slope([[0, 0], [size('balconyDepth') + 0.1, 0], [size('balconyDepth') + 0.1, -0.2], [0.3, -0.5], [0, -0.5]], 0.36).rotateY(out > 0 ? -P / 2 : P / 2), c, y + F - 0.12, out * w);
        }
        if (!f) continue;
        // 外挑走道：磚色欄板，上緣有缺口與托架撐起的白色壓頂
        k.box('trimTile', [-X, y - 0.14, out * w], [X, y, out * Z], 0.88);
        k.box('tile', [-X, y - 0.3, out * (Z - 0.16)], [X, y + 0.72, out * Z]);
        for (const x of [-X + 0.02, X - 0.18]) k.box('tile', [x, y - 0.3, out * (w + 0.36)], [x + 0.16, y + 0.72, out * (Z - 0.16)]);
        k.box('trimTile', [-X - 0.1, y + 0.98, out * (Z - 0.26)], [X + 0.1, y + 1.12, out * (Z + 0.12)]);
        lines.slice(0, -1).forEach((x, i) => {
          const wide = lines[i + 1]! - x;
          for (const [a, c] of [[0, 0.32], [0.42, 0.58], [0.68, 1]] as const) k.box('tile', [x + wide * a, y + 0.72, out * (Z - 0.16)], [x + wide * c, y + 0.98, out * Z]);
          if (fine) for (const q of [0.2, 0.5, 0.8]) k.part(`tooth${out}`, 'trimTile', () => new THREE.BoxGeometry(0.16, 0.42, 0.2).translate(0, 0.78, out * 0.1), x + wide * q, y, out * Z);
        });
      }
      // 東北端：白色壁柱之間為磚牆，中間開間有橫窗
      const cols = [-w, -w / 2, 0, w / 2, w];
      side('tile', -w, w, base, roof, X, 1, [0, 1, 2].flatMap((f) => [-w * 0.75, -w / 4, w / 4, w * 0.75].map((z, i): Win => ({ x: z, y: f * F + (i % 2 ? 2.15 : 0.95), w: w / 2 - 1, h: 0.85, panes: 4, glass: 'dark' }))));
      for (const z of cols) k.box('trimTile', [X - 0.05, base, z - 0.3], [X + 0.38, roof, z + 0.3]);
      // 西南端：整片磚牆，中央一道細縫
      side('rose', -w, w, base, roof, -X, -1);
      k.box('trimTile', [-X - 0.05, base, -0.06], [-X, roof, 0.06]);
      for (const z of [-w + 0.3, w - 0.3]) k.box('trimTile', [-X - 0.04, base, z - 0.3], [-X + 0.3, roof, z + 0.3]);
      k.box('stain', [X, base, -w - 0.2], [X + 1, 0.1 - up + 0.4, w * 0.9], 0.95);
      // 往外斜的大屋簷
      const ex = X + e, ez = w + size('balconyDepth') + e * 0.6;
      k.box('trimTile', [-ex + 0.35, roof - 0.12, -ez + 0.35], [ex - 0.35, roof + 0.05, ez - 0.35], 0.86);
      const ring = (a: number, y0: number, c: number, y1: number, mat: string) => {
        const lo = [[-ex + a, -ez + a], [ex - a, -ez + a], [ex - a, ez - a], [-ex + a, ez - a]], hi = [[-ex + c, -ez + c], [ex - c, -ez + c], [ex - c, ez - c], [-ex + c, ez - c]], pos: number[] = [];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = [lo[i]!, lo[j]!, hi[j]!, hi[i]!].map(([x, z], v) => [x!, v < 2 ? y0 : y1, z!]); for (const v of [0, 2, 1, 0, 3, 2]) pos.push(...q[v]!); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add(mat, g);
      };
      ring(0.35, roof - 0.12, 0.3, roof + 0.4, 'tile'); ring(0.42, roof + 0.4, 0.05, roof + 0.4 + fh, 'tile');
      const top = roof + 0.4 + fh;
      for (const [a, c] of [[[-ex, -ez], [ex, -ez + 0.3]], [[-ex, ez - 0.3], [ex, ez]], [[-ex, -ez], [-ex + 0.3, ez]], [[ex - 0.3, -ez], [ex, ez]]] as const) k.box('trimTile', [a[0], top - 0.02, a[1]], [c[0], top + 0.2, c[1]]);
      k.box('roof', [-ex + 0.25, top - 0.7, -ez + 0.25], [ex - 0.25, top - 0.5, ez - 0.25]);
      // 1 樓門前的磚色台階
      for (const [i, y] of [[0, -up * 0.66], [1, -up * 0.33], [2, 0]] as const) k.box('rose', [-X + endBay, base, w], [X - endBay + 0.6 - i * 0.3, y, Z - i * 0.35]);
    }

    if (d.part === 'lounge') {
      const h1 = F, mid = size('splitAt'), h2 = size('hallHeight'), ridge = size('ridgeHeight');
      // 西南段：深灰牆、方窗，屋頂外圍一圈浪板
      k.box('dark', [-X + 0.3, base, -Z + 0.3], [mid, h1 - 0.1, Z - 0.3]);
      const wins = (z: 1 | -1) => [0, 1, 2, 3, 4].map((i): Win => ({ x: -X + 1.5 + i * ((mid + X) / 5), y: z > 0 ? 0.8 : 1.7, w: 1.5, h: z > 0 ? 2 : 1, rows: z > 0 ? 3 : 1, glass: 'dark' }));
      face('grey', -X, mid, base, h1, Z, 1, wins(1)); face('grey', -X, mid, base, h1, -Z, -1, wins(-1)); side('grey', -Z, Z, base, h1, -X, -1);
      k.box('concrete', [-X - 0.3, h1, -Z - 0.35], [mid, h1 + 0.18, Z + 0.35]);
      k.box('mint', [-X, h1 + 0.18, Z + 0.05], [mid, h1 + 1.2, Z + 0.15]); k.box('rose', [-X, h1 + 0.18, -Z - 0.15], [mid, h1 + 1.1, -Z - 0.05]); k.box('mint', [-X - 0.1, h1 + 0.18, -Z - 0.1], [-X, h1 + 1.15, Z + 0.1]);
      if (fine) for (let x = -X + 0.15; x < mid; x += 0.3) for (const [z, m] of [[Z + 0.17, 'mint'], [-Z - 0.17, 'rose']] as const) k.part(`wave${m}`, m, () => new THREE.BoxGeometry(0.12, 0.98, 0.05).translate(0, 0.49, 0), x, h1 + 0.2, z);
      // 東北段：較高的淺色牆、上方橫窗與綠色雙坡鐵皮屋頂
      k.box('dark', [mid + 0.2, base, -Z + 0.3], [X - 0.3, h2 - 0.3, Z - 0.3]);
      const span = X - mid, high = [0, 1, 2, 3].map((i): Win => ({ x: mid + span * (0.14 + i * 0.235), y: 2.75, w: span * 0.2, h: 0.6, panes: 4, glass: 'dark' }));
      const lowWins: Win[] = [{ x: mid + span * 0.3, y: 0.85, w: 1.7, h: 1.3, panes: 8, glass: 'dark' }, { x: mid + span * 0.58, y: 0.85, w: 1.7, h: 1.3, panes: 8, glass: 'dark' }];
      face('trimTile', mid, X, base, h2, Z, 1, [...high, ...lowWins, { x: X - 1.2, y: 0, w: 1.7, h: 2.3, panes: 2, rows: 2, glass: 'dark', frame: 'steel' }]);
      face('trimTile', mid, X, base, h2, -Z, -1, [0, 1, 2].map((i): Win => ({ x: mid + span * (0.2 + i * 0.3), y: 1, w: 2.4, h: 1.5, panes: 4 })));
      side('trimTile', -Z, Z, base, h2, X, 1); side('trimTile', -Z, Z, base, h2, mid, -1);
      k.box('concrete', [mid - 0.1, 3.4, Z], [X, 3.6, Z + 0.3]);
      k.add('canopy', slope([[-Z - 1.1, 2.35], [-Z, 2.75], [-Z, 2.82], [-Z - 1.1, 2.42]], 2.2).rotateY(P / 2).translate(X - 1.2, 0, 0));
      const eave = size('eaveHeight'), o = 0.6;
      for (const s of [-1, 1]) {
        const run = Math.hypot(Z + o, ridge - eave), tilt = s * Math.atan2(ridge - eave, Z + o);
        k.add('mint', new THREE.BoxGeometry(span + 0.8, 0.08, run).rotateX(tilt).translate(mid + span / 2, (eave + ridge) / 2, (s * (Z + o)) / 2));
        if (fine) for (let x = mid - 0.2; x < X + 0.4; x += 0.6) k.part(`sheet${s}`, 'mint', () => new THREE.BoxGeometry(0.08, 0.05, run).rotateX(tilt), x, (eave + ridge) / 2 + 0.06, (s * (Z + o)) / 2);
        for (let i = 0; i <= 4; i++) k.box('steel', [mid + 0.2 + ((span - 0.5) * i) / 4, h2 - 0.1, s * (Z - 0.15) - 0.05], [mid + 0.3 + ((span - 0.5) * i) / 4, eave + 0.05, s * (Z - 0.15) + 0.05]);
      }
      k.box('red', [mid - 0.4, ridge - 0.02, -0.3], [X + 0.4, ridge + 0.12, 0.3]);
    }
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = make(false);
  lod.addLevel(make(true), 0);
  lod.addLevel(far, 140, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = P / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
