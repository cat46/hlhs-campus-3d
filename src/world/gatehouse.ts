import * as THREE from 'three';
import { plinth, type Building, type GatehouseDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit, type Hole } from './kit.ts';
import { letters, signFont, signTexture } from './sign.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });
const STONE = '#8d6a64';

/** 直式告示牌，一行一欄，由右往左排 */
function board(columns: string[], w: number, h: number, ground: string, ink: string) {
  const px = 256, py = Math.round((px * h) / w), n = Math.max(...columns.map((c) => c.length)), cw = px / columns.length, ch = py / n;
  const map = signTexture(px, py, columns.join(''), (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, px, py);
    g.fillStyle = ink;
    g.font = signFont(Math.round(Math.min(cw, ch) * 0.84));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    columns.forEach((c, i) => [...c].forEach((t, j) => g.fillText(t, px - cw * (i + 0.5), ch * (j + 0.55))));
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.93 }));
  m.receiveShadow = true;
  return m;
}

/**
 * 傳達室與校門。區域座標：X 正向為東北（圖資大樓側），Z 正向為校內，負向為校外道路；y=0 是地面。
 * 位置由四張照片與科學館、圖資大樓、車道的相對關係推估，尺寸待實測。監視器不建模，跑馬燈不放文字。
 */
export function buildGatehouse(b: Building, d: GatehouseDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const [x0, x1, z0, z1] = d.body, H = size('clearHeight'), top = H + size('fasciaHeight'), out = size('eaveReach'), tall = size('pillarHeight');
  const [mx, mz] = d.pillar, [bx, bz] = d.banyan, line = d.gateLine, p0 = d.lane[0], p1 = d.lane[1];
  const materials = {
    ...palette(b.color), peach: flat('#e3cfb9'), orange: flat('#d9b49e'), drive: rainable(flat('#a9aaa6')), plate: flat('#d8d4c9'), granite: flat(STONE), marble: flat('#e6e4de'), jade: flat('#66756c', { roughness: 0.6 }), slab: flat('#8f9493'), wall: flat('#b9bab6'),
    rail: flat('#e4e1d6', { roughness: 0.6 }), chrome: flat('#8d8578', { roughness: 0.4, metalness: 0.3 }), wood: flat('#a18b78'), red: flat('#b8685c'), arm: flat('#efede8'), armRed: flat('#b8685c'), black: flat('#3f4242'), grey: flat('#c3c8ca'),
    leaf: flat('#7f927a'), bark: flat('#8c7d6f'), root: flat('#94735f'), step: rainable(flat('#bdb8ac')),
  };

  function make(level: 0 | 1 | 2) {
    const fine = level === 0, k = new Kit(materials), P = Math.PI, { window, rail, slope } = trim(k, fine, 3);
    const under = (y0: number, v = 0.76) => (_x: number, y: number) => (y > y0 ? v : 1);

    // ---- 傳達室 ----
    k.box('peach', [x0, -0.4, z0 + 0.2], [x1 - 0.2, H, z1 - 0.2]);
    // 車道側：公布欄上方高窗、白色雙開門、窗、收發窗口
    const side: [z: number, y: number, w: number, h: number, panes: number, rows: number][] = [[z1 - 1.3, 2.3, 1.7, 0.6, 2, 1], [z1 - 3.25, 0.02, 1.25, 2.85, 2, 3], [z1 - 4.75, 1, 1.15, 1.75, 2, 3], [z0 + 1.05, 1.05, 1.4, 1.75, 2, 3]];
    k.sideWall('peach', z0, z1, -0.4, H, x1 - 0.1, 0.2, side.map(([z, y, w, h]): Hole => ({ x: z - w / 2, y, w, h })), under(H - 0.5, 0.86));
    for (const [z, y, w, h, n, r] of side) window(x1 - 0.13, y, w, h, z, 'glass', P / 2, n, r, y < 0.5 ? 'white' : 'slab');
    // 校內側：灰白門與窗；校外側：深色門
    const front: [x: number, y: number, w: number, h: number, mat: string, panes: number, rows: number][] = [[x1 - 0.95, 0.02, 0.95, 2.6, 'glass', 1, 3], [x1 - 2.7, 1, 1.3, 1.6, 'dark', 3, 2]];
    k.wall('peach', x0, x1, -0.4, H, z1 - 0.1, 0.2, front.map(([x, y, w, h]) => ({ x: x - w / 2, y, w, h })), under(H - 0.5, 0.86));
    for (const [x, y, w, h, m, n, r] of front) window(x, y, w, h, z1 - 0.13, m, 0, n, r, 'grey');
    k.box('grey', [x1 - 1.38, 0.02, z1 - 0.16], [x1 - 0.52, 0.95, z1 - 0.1]);
    k.wall('peach', x0, x1, -0.4, H, z0 + 0.1, 0.2, [{ x: x1 - 1.35, y: 0.02, w: 0.95, h: 2.75 }], under(H - 0.5, 0.86));
    window(x1 - 0.875, 0.02, 0.95, 2.75, z0 + 0.13, 'dark', P, 3, 6, 'jade');
    // 公布欄、收發窗口的石台
    k.box('slab', [x1, 0.95, z1 - 2.25], [x1 + 0.1, 2.2, z1 - 0.35]);
    k.box('white', [x1 + 0.08, 1.01, z1 - 2.19], [x1 + 0.115, 2.14, z1 - 0.41]);
    k.box('jade', [x1 - 0.05, 0.93, z0 + 0.2], [x1 + 0.42, 1.03, z0 + 1.95]);
    // 出挑的橘色屋簷，西南端延伸到科學館前
    const e: [number, number, number, number] = [d.eaveEnd, x1 + out, z0 - 0.7, z1 + out];
    k.box('orange', [e[0], H, e[2]], [e[1], H + 0.18, e[3]], (_x, y) => (y < H + 0.05 ? 0.82 : 1));
    for (const [a, c, f, g] of [[e[0], e[1], e[2], e[2] + 0.16], [e[0], e[1], e[3] - 0.16, e[3]], [e[0], e[0] + 0.16, e[2] + 0.16, e[3] - 0.16], [e[1] - 0.16, e[1], e[2] + 0.16, e[3] - 0.16]] as const) k.box('orange', [a, H + 0.18, f], [c, top, g]);
    k.box('concrete', [e[0] + 0.16, H + 0.18, e[2] + 0.16], [e[1] - 0.16, H + 0.45, e[3] - 0.16]);
    for (let z = z0 + 0.12; z < z1 + 0.1; z += (z1 - z0 - 0.24) / 3) k.box('plate', [x1, H - 0.28, z - 0.12], [e[1] - 0.1, H + 0.02, z + 0.12], 0.86);
    for (const x of [x1 - 0.12, (x0 + x1) / 2, x0 + 0.12]) k.box('plate', [x - 0.12, H - 0.28, z1], [x + 0.12, H + 0.02, e[3] - 0.1], 0.86);

    // ---- 往科學館端門的台階 ----
    const [sx, sz0, sz1, rise] = d.steps, n = 6;
    k.box('step', [sx, -0.3, sz0], [sx + 1.1, rise, sz1]);
    for (let i = 1; i < n; i++) k.box('step', [sx, -0.3, sz0], [sx + 1.1 + 0.32 * i, (rise * (n - i)) / n, sz1]);

    // ---- 校名石柱：兩片花崗石夾一道溝，下段白色大理石，兩側弧形石座 ----
    const w = 0.42, dz = 0.52, foot = 1.95;
    for (const s of [-1, 1]) {
      k.add('granite', slope([[-dz, foot], [dz, foot], [dz - 0.06, tall - (s > 0 ? 0 : 0.05)], [-dz + 0.06, tall - (s > 0 ? 0 : 0.05)]], w - 0.03).rotateY(P / 2).translate(mx + s * (w / 2 + 0.015), 0, mz));
      k.box('marble', [mx + s * 0.03, 0, mz - dz - 0.06], [mx + s * (w + 0.03), foot, mz + dz + 0.06]);
      const arc = Array.from({ length: 9 }, (_, i): [number, number] => { const a = (P / 2) * (i / 8); return [s * (w + 1.15 - 1.1 * Math.sin(a)), 0.72 + (foot - 0.8) * (1 - Math.cos(a))]; });
      k.add('jade', slope([[s * w, 0], [s * (w + 1.15), 0], ...arc, [s * w, foot - 0.08]], 0.92).translate(mx, 0, mz));
    }
    k.box('black', [mx - 0.035, 0, mz - dz - 0.02], [mx + 0.035, tall - 0.25, mz + dz + 0.02]);
    // 朝車道弧面上的白色石板
    for (let i = 0; i < 4; i++) {
      const q = (j: number) => { const a = (P / 2) * (j / 8); return [mx - (w + 1.15 - 1.1 * Math.sin(a)), 0.74 + (foot - 0.8) * (1 - Math.cos(a))] as const; }, [ax, ay] = q(i), [cx, cy] = q(i + 1);
      k.add('marble', new THREE.BoxGeometry(Math.hypot(cx - ax, cy - ay), 0.03, 0.66).rotateZ(Math.atan2(cy - ay, cx - ax)).translate((ax + cx) / 2, (ay + cy) / 2 + 0.01, mz));
    }

    // ---- 圍牆、門柱、跑馬燈 ----
    const [qx, qz] = d.post;
    k.box('marble', [qx - 0.44, 0, qz - 0.4], [qx + 0.44, 2.05, qz + 0.4]);
    k.box('black', [qx - 0.05, 0, qz - 0.415], [qx + 0.05, 2.06, qz + 0.415]);
    k.box('wall', [d.wallEnds[0], -0.3, qz - 0.2], [qx - 0.44, 1.3, qz + 0.05]);
    k.box('wall', [mx + 1.3, -0.3, mz - 0.1], [d.wallEnds[1], 1.35, mz + 0.15]);
    k.box('black', [qx - 6.2, 2.15, qz - 0.42], [qx - 0.3, 2.72, qz - 0.08]);
    for (const x of [qx - 5.6, qx - 2.6]) k.box('slab', [x - 0.09, 1.3, qz - 0.28], [x + 0.09, 2.15, qz - 0.1]);
    // 木柵欄
    const fx = mx + 0.9, fz = mz + 0.8, gx = d.pier - 0.1, m = Math.round(Math.hypot(gx - fx, line - 0.4 - fz) / (fine ? 0.17 : 0.34));
    for (let i = 0; i <= m; i++) k.part('picket', 'wood', () => new THREE.BoxGeometry(fine ? 0.13 : 0.28, 1.25, 0.04).translate(0, 0.62, 0), fx + ((gx - fx) * i) / m, 0, fz + ((line - 0.4 - fz) * i) / m, P / 2);

    // 出入口順坡接到馬路
    k.add('drive', slope([[d.ramp[0], 0.1], [d.ramp[1], -0.8], [d.ramp[1], -0.325], [d.ramp[0] - 0.02, 0.1]].map(([z, y]): [number, number] => [-z!, y!]), 9.4).rotateY(P / 2).translate((qx + mx) / 2, 0, 0));

    // ---- 大門：灰色門柱、柵欄機、伸縮門、小門 ----
    k.box('slab', [p0 - 0.42, 0, line - 0.75], [p0 + 0.42, 2, line + 0.05]);
    k.box('slab', [d.pier - 0.35, 0, line - 0.75], [d.pier + 0.5, 2.05, line - 0.05]);
    k.box('orange', [p0 - 0.22, 0, line + 0.35], [p0 + 0.22, 1.12, line + 0.85]);
    k.box('arm', [p0 + 0.2, 0.96, line + 0.56], [p1, 1.06, line + 0.61]);
    for (let x = p0 + 0.7; x < p1 - 0.3; x += 0.85) k.box('armRed', [x, 0.955, line + 0.555], [x + 0.32, 1.065, line + 0.615]);
    rail(x1 + 0.1, line - 0.25, p0 - 0.42, line - 0.25, 0);
    rail(x1 + 0.1, line - 0.25, p0 - 0.42, line - 0.25, 0.55);
    k.box('chrome', [p0 + 0.42, 0.1, line + 0.16], [d.pier - 0.35, 0.115, line + 0.2]);
    const loops = fine ? 15 : 7;
    for (let i = 0; i < loops; i++) k.part('loop', 'chrome', () => {
      const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.17, 0], [-0.17, 1.2], [-0.12, 1.42], [0, 1.52], [0.12, 1.42], [0.17, 1.2], [0.17, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0))), fine ? 18 : 8, 0.035, 5);
      return t.toNonIndexed();
    }, p1 + 0.15 + ((d.pier - p1 - 0.65) * i) / (loops - 1), 0.1, line + 0.18, P / 2 - 0.35);
    if (fine) for (let i = 0; i < loops - 1; i++) for (const s of [-1, 1]) k.part(`cross${s}`, 'chrome', () => new THREE.BoxGeometry(0.03, 0.95, 0.03).rotateZ(s * 0.2), p1 + 0.25 + ((d.pier - p1 - 0.65) * i) / (loops - 1), 0.75, line + 0.18 + s * 0.1);
    k.box('grey', [p1 - 0.06, 0.1, line + 0.05], [p1 + 0.1, 1.5, line + 0.32]);

    // ---- 老榕樹：多股樹幹、氣根、寬樹冠 ----
    const tree = size('banyanHeight'), stems = [[0, 0, 0.42], [0.35, 0.2, 0.26], [-0.3, 0.25, 0.28], [0.1, -0.35, 0.24], [-0.25, -0.25, 0.2]] as const;
    for (const [a, c, r] of stems) k.add('bark', new THREE.CylinderGeometry(r * 0.7, r * 1.15, 5.2, 7).rotateZ(-a * 0.42).rotateX(c * 0.42).translate(bx + a * 1.5, 2.5, bz + c * 1.5));
    // 板根
    for (let i = 0; i < 9; i++) k.add('bark', new THREE.ConeGeometry(0.2, 1.1, 5).rotateZ(-1.2).translate(0.6, 0.14, 0).rotateY(i * 0.7).translate(bx, 0, bz));
    const blobs = [[0, 0.72, 0, 3.4], [-3.4, 0.6, -0.4, 2.7], [2.6, 0.62, -0.7, 2.7], [-0.6, 0.6, -3.1, 2.7], [0.4, 0.58, 2.6, 2.5], [-2.6, 0.78, 1.6, 2.2], [2, 0.8, 1.4, 2.1], [-1.4, 0.88, -1.2, 1.9], [1.1, 0.9, -1, 1.7], [-4.6, 0.5, 1.4, 1.9], [4.2, 0.52, 0.6, 1.9], [2.3, 0.5, -2.9, 2], [-3.2, 0.5, -2.9, 2]];
    for (const [a, h, c, r] of blobs) k.add('leaf', new THREE.IcosahedronGeometry(r!, level === 2 ? 1 : 2).scale(1, 0.82, 1).translate(bx + a!, tree * h!, bz + c!), (_x, y) => 0.66 + 0.34 * THREE.MathUtils.smoothstep(y, tree * 0.32, tree * 0.85));
    if (level < 2) for (let i = 0; i < 44; i++) {
      // 外圈的小枝葉團，讓樹冠輪廓不會太圓滑
      const [a, h, c, r] = blobs[i % blobs.length]!, t = i * 2.399, v = ((i * 13) % 17) / 17 - 0.35, u = Math.sqrt(1 - v * v) * r! * 0.93;
      k.add('leaf', new THREE.IcosahedronGeometry(0.75 + (i % 5) * 0.14, 1).translate(bx + a! + Math.cos(t) * u, tree * h! + v * r! * 0.78, bz + c! + Math.sin(t) * u), (_x, y) => 0.7 + 0.34 * THREE.MathUtils.smoothstep(y, tree * 0.32, tree * 0.85));
    }
    if (level < 2) for (let i = 0; i < (fine ? 46 : 14); i++) {
      const a = i * 2.4, r = 0.7 + ((i * 7) % 23) / 9, long = 1.1 + ((i * 5) % 11) / 7;
      k.add('root', new THREE.CylinderGeometry(0.025, 0.012, long, 4).translate(bx + Math.cos(a) * r, 4.35 - long / 2 + 0.7, bz + Math.sin(a) * r));
    }
    return k.build(b.id);
  }

  const near = make(0), far = make(2);
  const put = (m: THREE.Mesh, x: number, y: number, z: number, turn: number) => { m.position.set(x, y, z); m.rotation.y = turn; near.add(m); };
  put(letters(d.sign, 0.66, 0.72, true, '#c5a45c', STONE), mx - 0.42 - 0.035, 1.95 + (tall - 1.95) / 2, mz, -Math.PI / 2);
  put(board(['前有感應', '切勿跟車'], 0.62, 1.05, '#e3cb62', '#a8433b'), p0, 1.05, line - 0.76, Math.PI);
  put(board(['停車再開', '禮讓行人'], 0.44, 0.95, '#4f8a6a', '#f2f1ea'), p1 + 0.02, 0.95, line + 0.33, 0);
  put(board(['校區速限', '當心行人'], 0.44, 0.95, '#4f8a6a', '#f2f1ea'), p1 + 0.02, 0.95, line + 0.04, Math.PI);
  const lod = new THREE.LOD();
  lod.addLevel(near, 0);
  lod.addLevel(make(1), 90, 0.08);
  lod.addLevel(far, 260, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
