import * as THREE from 'three';
import type { Building, LibraryDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit, type Hole, type Shade } from './kit.ts';
import { signFont, signTexture } from './sign.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

const WALL = '#b4b7b5', BRICK = '#ab7f73';

/** 直接固定在牆上的金字，底色與牆同色；down 為直式 */
function letters(text: string, size: number, step: number, down: boolean, color: string, ground: string) {
  const n = text.length, px = 128, gap = Math.round((px * step) / size), long = gap * (n - 1) + px;
  const map = signTexture(down ? px : long, down ? long : px, text, (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, long, long);
    g.fillStyle = color;
    g.font = signFont(112);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...text].forEach((t, i) => g.fillText(t, px / 2 + (down ? 0 : i * gap), px / 2 + 6 + (down ? i * gap : 0)));
  });
  const run = size + step * (n - 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(down ? size : run, down ? run : size), new THREE.MeshStandardMaterial({ map, roughness: 0.93 }));
  m.receiveShadow = true;
  return m;
}

/**
 * 圖資大樓。區域座標：X 正向為東北（舊館側），Z 正向為東南（草坪側，大門）、負向為路側。
 * 長向五開間，西南端 1 樓架空；雙坡屋頂，兩端各有一片出挑的牆板。尺寸皆為照片與地圖推估。
 */
export function buildLibrary(b: Building, d: LibraryDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), base = -size('plinth'), R = size('length') / 2, L = -R, S = size('depth') / 2;
  const bay = size('bay'), top = 2 * F + size('topHeight'), ridge = top + size('roofRise'), out = size('eaveReach'), q = 0.45;
  /** 磚柱中心，由西南往東北 */
  const pier = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((n) => n * bay);
  const open = pier[1]!, rear = d.brickEnd;
  const materials = {
    ...palette(b.color), pebble: flat(WALL), brick: flat(BRICK), clay: rainable(flat('#a3736a')), rail: flat('#a7a9a6', { roughness: 0.45, metalness: 0.3 }), check: rainable(flat('#8d8f8c')),
  };

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, slope, rail } = trim(k, fine, F);
    const under = (y: number, v = 0.78): Shade => (_x, yy) => (yy < y ? v : 1);
    /** 沿 X 或 Z 的窗，同時回報開口 */
    type Win = [at: number, y: number, w: number, h: number, panes: number, rows: number];
    const holes = (list: Win[]): Hole[] => list.map(([at, y, w, h]) => ({ x: at - w / 2, y, w, h }));
    const glazeX = (list: Win[], z: number, turn: number) => list.forEach(([x, y, w, h, p, r], i) => window(x, y, w, h, z, i % 3 === 1 ? 'curtain' : 'glass', turn, p, r));
    const glazeZ = (list: Win[], x: number, turn: number) => list.forEach(([z, y, w, h, p, r], i) => window(x, y, w, h, z, i % 3 === 1 ? 'curtain' : 'glass', turn, p, r));
    const sill = 0.72, tall = 2.25, up = [F, 2 * F];

    // ---- 樓板與 1 樓地坪 ----
    // 略小於外牆，避免與牆面重疊閃爍
    k.box('concrete', [L + 0.05, base, -S + 0.05], [R - 0.05, 0, S - 0.05], under(base + 0.05, 0.85));
    for (const y of up) k.box('white', [L + 0.1, y - 0.3, -S + 0.1], [R - 0.1, y, S - 0.3], under(y - 0.05, 0.8));
    if (fine) for (let i = 0; i < 15; i++) for (let j = 0; j < 32; j++) if ((i + j) % 2) k.part('check', 'check', () => new THREE.BoxGeometry(0.5, 0.012, 0.5), L + 0.55 + i * 0.5, 0.004, rear + 0.5 + j * 0.5);

    // ---- 正面：每開間兩扇窗、窗下出挑板、磚柱 ----
    const front: Win[] = [];
    for (let i = 0; i < 5; i++) for (const y of up) for (const s of [-1, 1]) front.push([pier[i]! + bay / 2 + s * 1.65, y + sill, 2.1, tall, 3, 3]);
    k.wall('pebble', L, R, F - 0.15, top, S - 0.12, 0.24, holes(front), under(F));
    glazeX(front, S - 0.12, 0);
    for (let i = 0; i < 5; i++) {
      const x0 = pier[i]! + q, x1 = pier[i + 1]! - q;
      for (const y of i === 2 ? [] : up) k.box('pebble', [x0, y - (i ? 0.18 : 0.34), i ? S : S - 0.3], [x1, y + 0.32, S + 0.45], under(y - 0.1));
      if (i === 0 || i === 2) continue;
      // 1 樓連續窗
      const n = i === 4 ? 6 : 5, w = +((x1 - x0) / n).toFixed(3), low: Win[] = Array.from({ length: n }, (_, j): Win => [x0 + w * (j + 0.5), 0.35, w, 2.75, 2, 3]);
      k.box('pebble', [x0, base, S - 0.24], [x1, 0.35, S]);
      k.box('pebble', [x0, 3.1, S - 0.24], [x1, F, S], 0.92);
      glazeX(low, S - 0.12, 0);
    }
    for (const x of pier) k.box('brick', [x - q, base, S - 0.45], [x + q, top - 0.1, S + 0.22]);

    // ---- 大門：內凹門廳、玻璃雨遮、台階 ----
    const gx = pier[3]! - q, gz = S - 1.5;
    for (const s of [-1, 1]) { k.box('pebble', [s * gx - 0.12, 0, gz], [s * gx + 0.12, F, S], 0.88); k.box('pebble', [Math.min(s * gx, s * 2.4), 0, gz - 0.1], [Math.max(s * gx, s * 2.4), F, gz + 0.1], 0.9); }
    k.box('pebble', [-gx, 3, gz - 0.1], [gx, F, gz + 0.1], 0.85);
    window(0, 0.02, 2.4, 2.3, gz, 'glass', 0, 2, 1);
    for (const s of [-1, 1]) window(s * 1.8, 0.02, 1.2, 2.3, gz, 'glass', 0, 1, 1);
    window(0, 2.34, 4.8, 0.64, gz, 'glass', 0, 4, 1);
    k.box('steel', [-4.3, F + 0.28, S + 2.5], [4.3, F + 0.4, S + 2.62]);
    k.box('steel', [-4.3, F - 0.02, S + 0.2], [4.3, F + 0.1, S + 0.32]);
    k.add('pane', new THREE.BoxGeometry(8.6, 0.04, 2.45).rotateX(-0.12).translate(0, F + 0.28, S + 1.4));
    if (fine) for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) {
      k.part('canopyArm', 'steel', () => new THREE.BoxGeometry(0.08, 0.16, 2.45).rotateX(-0.12), x, F + 0.17, S + 1.4);
      k.part('canopyRod', 'steel', () => new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6).rotateX(-1.05).translate(0, 0.45, 0.8), x, F + 0.3, S + 0.1);
    }
    k.box('concrete', [-5, base, S], [5, 0, S + 1.5]);
    for (let i = 1; i < 4; i++) k.box('concrete', [-5, base, S + 1.5], [5, (base * i) / 4, S + 1.5 + 0.34 * i]);
    // 兩側坡道：由平台往外下降
    for (const [x0, x1] of [[open + 0.4, open + 5.2], [5, 9.8]] as const) {
      k.add('concrete', slope([[x0, base], [x1, base], [x1, base + 0.04], [x0, 0]], 1.3).translate(0, 0, S + 0.85));
      for (const z of [S + 0.24, S + 1.46]) rail(x0, z, x1, z, 0, base + 0.04);
    }

    // ---- 西南端 1 樓架空：圓柱、三面台階、玻璃門 ----
    k.box('brick', [L, base, S - 0.9], [L + 0.9, F, S - 0.1]);
    for (const z of [2.4, -3.2]) k.part('roundColumn', 'pebble', () => new THREE.CylinderGeometry(0.45, 0.45, F - 0.3, 20).translate(0, (F - 0.3) / 2, 0), L + 0.65, 0, z);
    for (let i = 1; i < 4; i++) k.box('concrete', [L + 0.9, base, S - 0.1], [open - 0.5, (base * i) / 4, S + 0.32 * i]);
    k.sideWall('pebble', rear, S - 0.3, 0, F, open, 0.24, [{ x: 4, y: 0.02, w: 4.8, h: 2.9 }, { x: -0.4, y: 0.02, w: 1.1, h: 2.3 }], 0.86);
    window(open, 0.02, 4.8, 2.9, 6.4, 'glass', -P / 2, 4, 2);
    window(open, 0.02, 1.1, 2.3, 0.15, 'dark', -P / 2, 1, 1);
    k.box('pebble', [L + 0.2, 0, rear - 0.2], [open, F, rear + 0.05], 0.86);

    // ---- 西南山牆 ----
    const west: Win[] = up.flatMap((y): Win[] => [[6.2, y + sill - 0.1, 6, 2.4, 6, 3], [1.35, y + sill - 0.1, 1.1, 2.4, 1, 4], [-1.9, y + sill - 0.1, 1.1, 2.4, 1, 4], [-4.8, y + sill - 0.1, 2.3, 2.4, 2, 3]]);
    k.sideWall('pebble', rear, S - 0.3, F - 0.35, top, L + 0.12, 0.24, holes(west), under(F));
    glazeZ(west, L + 0.12, -P / 2);
    k.box('brick', [L - 0.12, base, -S - 0.05], [L + 4, top - 0.1, rear]);
    k.box('brick', [L - 0.12, base, S - 0.9], [L + 0.4, top - 0.1, S + 0.22]);
    for (const y of up) k.box('pebble', [L - 0.4, y - 0.18, 0.4], [L, y + 0.32, S - 0.9], under(y - 0.1));

    // ---- 東北山牆：側門、壁柱、樓層橫梁 ----
    const [f0, p0, p1] = d.eastRibs, east: Win[] = up.flatMap((y): Win[] => [[7.9, y + sill, 2, tall, 2, 3], [4.7, y + sill, 2, tall, 2, 3], [-2.7, y + sill, 1.9, tall, 2, 3], [-6.1, y + sill, 0.9, tall, 1, 3]]);
    east.push([-2.7, 0.75, 1.9, 2.3, 2, 3], [-6.1, 0.75, 0.9, 2.3, 1, 3]);
    k.sideWall('pebble', -S + 0.1, S - 0.3, base, top, R - 0.12, 0.24, [...holes(east), { x: 3.4, y: 0.02, w: 5.6, h: 2.95 }], (_x, y) => (y > top - 0.5 ? 0.88 : 1));
    glazeZ(east, R - 0.12, P / 2);
    window(R - 0.12, 0.02, 5.6, 2.95, 6.2, 'glass', P / 2, 4, 2);
    for (const z of [p0, p1]) k.box('pebble', [R, base, z - 0.4], [R + 0.32, top, z + 0.4]);
    for (const y of up) for (const [z0, z1] of [[f0 + 0.2, S - 0.9], [p0 + 0.4, f0 - 0.2], [p1 + 0.4, p0 - 0.4], [-S + 0.9, p1 - 0.4]] as const) k.box('pebble', [R, y - 0.3, z0], [R + 0.22, y + 0.4, z1], under(y - 0.2));
    k.box('brick', [R - 0.4, base, S - 0.9], [R + 0.12, top - 0.1, S + 0.22]);
    k.box('brick', [R - 0.9, base, -S - 0.12], [R + 0.35, top - 0.1, -S + 0.9]);
    k.box('concrete', [R, base, f0], [R + 1.5, -0.02, S - 1]);
    k.box('concrete', [R, base, f0], [R + 1.85, base / 2, S - 1]);
    k.box('steel', [R + 1.7, F - 0.3, f0 + 0.2], [R + 1.8, F - 0.18, S - 0.4]);
    k.add('pane', new THREE.BoxGeometry(1.8, 0.04, S - 0.6 - f0).translate(R + 0.9, F - 0.2, (S - 0.2 + f0) / 2));
    if (fine) for (let i = 0; i < 5; i++) k.part('sideArm', 'steel', () => new THREE.BoxGeometry(1.8, 0.12, 0.07), R + 0.9, F - 0.28, f0 + 0.4 + ((S - 1 - f0) * i) / 4);

    // ---- 兩端出挑的牆板與平屋簷 ----
    for (const [s, z] of [[-1, d.westFin], [1, f0]] as const) {
      const a = s * R, e = s * (R + size('finReach'));
      k.box('pebble', [Math.min(a, e), base, z - 0.18], [Math.max(a, e), top + 0.02, z + 0.18]);
      k.box('white', [Math.min(a, e), top, z - 0.18], [Math.max(a, e), top + 0.28, S + out], under(top + 0.05, 0.82));
    }

    // ---- 路側：直向遮陽板、磚柱、樓梯塔 ----
    const back: Win[] = [], fins = (x0: number, x1: number, n: number) => {
      const w = (x1 - x0) / n, y0 = F + 0.05, z = -S - 0.85;
      for (let i = 0; i <= n; i++) k.box('pebble', [x0 + w * i - 0.08, y0, z], [x0 + w * i + 0.08, top, -S]);
      for (const y of [y0, 2 * F + 0.05]) k.box('pebble', [x0, y, z + 0.05], [x1, y + 0.14, -S], under(y + 0.04));
      for (let i = 0; i < n; i++) for (const y of up) back.push([x0 + w * (i + 0.5), y + 0.55, Math.min(1.05, +(w - 0.35).toFixed(2)), 2, 2, 3]);
    };
    const [t0, t1] = d.tower;
    fins(pier[4]! + 4.1, R - 0.9, 3);
    fins(pier[3]! + 0.6, pier[3]! + 3.4, 2);
    fins(t1 + 0.4, pier[3]! - 0.6, 5);
    for (const x of [pier[4]! + 1.75, pier[4]! - 1.75]) for (const y of up) back.push([x, y + 0.85, 2.2, 1.9, 2, 3]);
    for (const y of up) back.push([(L + 4 + t0) / 2, y + sill, 2, tall, 2, 3]);
    for (const x of [pier[4]! + 5.5, pier[4]! + 2, pier[4]! - 2]) back.push([x, 0.9, 1.4, 1.5, 2, 1]);
    k.wall('pebble', L + 4, R - 0.9, base, top, -S + 0.12, 0.24, holes(back.filter(([x]) => x < t0 || x > t1)));
    glazeX(back.filter(([x]) => x < t0 || x > t1), -S + 0.12, P);
    for (const x of [pier[4]!, pier[3]!]) k.box('brick', [x - q, base, -S - 0.2], [x + q, top, -S + 0.1]);
    const th = top + size('towerRise'), tz = -S - 0.6, tf = -S + 5.6;
    k.box('pebble', [t0 + 1, base, tz + 0.25], [t1 - 1, th - 0.1, tf]);
    for (const [x0, x1] of [[t0, t0 + 1.1], [t1 - 1.1, t1]] as const) k.box('brick', [x0, base, tz], [x1, th - 0.1, tf]);
    k.box('brick', [t0 + 1, th - 2.2, tf - 0.2], [t0 + 4.6, th - 0.1, tf + 0.06]);
    k.box('white', [t0 - 0.12, th - 0.1, tz - 0.12], [t1 + 0.12, th + 0.12, tf + 0.18]);
    for (const y of [F * 0.62, F * 1.62]) window(t0 + 3, y + 0.4, 2.2, 1.2, tz + 0.24, 'glass', P, 3, 2);
    for (const x of [t0 + 3.4, t1 - 3.2, t1 - 1.8]) window(x, th - 1.25, 1.1, 0.75, tf + 0.08, 'glass', 0, 2, 1);

    // ---- 雙坡屋頂 ----
    const mid = -(S + out), zs = [S + out, 0, mid] as const, long = 2 * R + 1.8;
    const roof = (lift: number, thick: number, trimmed: number, mat: string, shade: Shade) => k.add(mat, slope([[-zs[0] + trimmed, top + lift], [0, ridge + lift], [-zs[2] - trimmed, top + lift], [-zs[2] - trimmed, top + lift + thick], [0, ridge + lift + thick], [-zs[0] + trimmed, top + lift + thick]], long - trimmed * 2).rotateY(P / 2), shade);
    roof(0, 0.26, 0, 'white', (_x, y) => (y < top + 0.03 ? 0.84 : 1));
    roof(0.27, 0.05, 0.3, 'clay', 1);
    for (const s of [-1, 1]) k.add('pebble', slope([[-S, top - 0.02], [S, top - 0.02], [S, top + 0.1], [0, ridge - 0.02], [-S, top + 0.1]], 0.24).rotateY(P / 2).translate(s * (R - 0.12), 0, 0), 0.94);
    k.box('white', [L, top - 0.35, S - 0.02], [R, top, S + 0.3], 0.84);
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    k.box('pebble', [open, base, -S], [R, F, S]);
    k.box('brick', [L, base, -S], [L + 4, F, rear]);
    k.box('pebble', [L, F - 0.3, -S], [R, top, S]);
    for (const y of [F, 2 * F]) k.box('glass', [L + 1, y + 0.72, -S + 1], [R - 1, y + 2.9, S + 0.02]);
    for (const x of pier) k.box('brick', [x - q, base, S - 0.4], [x + q, top, S + 0.22]);
    k.box('pebble', [d.tower[0], base, -S - 0.6], [d.tower[1], top + size('towerRise'), -S + 5.6]);
    const s = S + out;
    k.add('clay', new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-s, top), new THREE.Vector2(s, top), new THREE.Vector2(0, ridge + 0.3)]), { depth: 2 * R + 1.8, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-R - 0.9, 0, 0));
    return k.build(b.id);
  }

  const near = make(true), name = letters('樓大資圖', 0.8, 1.62, false, '#93681a', WALL), side = letters('圖資大樓', 1.05, 1.42, true, '#e0bd6c', BRICK);
  name.position.set(0, 2 * F + 0.18, S + 0.05);
  side.position.set(L - 0.18, 2 * F + 0.3, (rear - S) / 2);
  side.rotation.y = -Math.PI / 2;
  near.add(name, side);
  const lod = new THREE.LOD(), far = mass();
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], -base, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
