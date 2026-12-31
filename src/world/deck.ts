import * as THREE from 'three';
import { plinth, type Building, type DeckDetail, type Point } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { boxes, Kit } from './kit.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true });

function layout(d: DeckDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const H = size('length') / 2, W = size('width') / 2, lane = -size('laneDrop'), z0 = -W - size('laneWidth'), [g0, g1] = d.gate;
  return { size, H, W, lane, z0, z1: W + 0.7, x0: d.lane[0], x1: d.lane[1], g0, g1, zr: z0 - 5 };
}

/** 車棚走道比校園地坪低，回傳要挖空的範圍（[東, 北]） */
export function laneOutline(b: Building, d: DeckDetail): Point[] {
  const { x0, x1, z0, z1, zr, g0, g1 } = layout(d), h = THREE.MathUtils.degToRad(b.heading), s = Math.sin(h), c = Math.cos(h);
  return ([[x0, z0], [g0, z0], [g0, zr], [g1, zr], [g1, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map(([x, z]): Point => [d.origin[0] + x * s + z * c, d.origin[1] + x * c - z * s]);
}

/**
 * 觀海平台：仁愛樓海側的長條木棧平台，由鋼柱撐起，下方是車棚，旁邊是比停車區低一階的走道。
 * 區域座標：X 正向為東北（和平樓側），Z 正向為海側；y=0 是校園地坪。
 */
export function buildDeck(b: Building, d: DeckDetail) {
  const { size, H, W, lane, z0, z1, zr, x0, x1, g0, g1 } = layout(d), y = size('deckHeight'), bay = size('columnBay'), base = -0.9, wallZ = W + size('gap');
  const materials = {
    ...palette(b.color), wood: rainable(flat('#b3a89a')), woodDark: rainable(flat('#aaa092')), post: flat('#c2b49f'), cap: flat('#857a72'), rod: flat('#7a7671'), rust: flat('#83746f'),
    board0: flat('#a39588'), board1: flat('#ada093'), board2: flat('#978a7f'), lane: rainable(flat('#a4a5a1')), kerb: rainable(flat('#c0beb6')), line: flat('#d6b37c'), pebble: rainable(flat('#dedcd3')), leaf: flat('#879a77'), tyre: flat('#6a6c6d'), cone: flat('#dba27c'),
  };

  function make(fine: boolean) {
    const k = new Kit(materials), { slope } = trim(k, fine, 3), legs = Math.round((2 * H - 1) / bay), step = (2 * H - 1) / legs, lx = (i: number) => -H + 0.5 + step * i;
    // ---- 平台：木板橫鋪，深淺相間 ----
    const n = fine ? 200 : 1;
    for (let i = 0; i < n; i++) k.box(i % 2 ? 'woodDark' : 'wood', [-H + (2 * H * i) / n, y - 0.1, -W], [-H + (2 * H * (i + 1)) / n - (fine ? 0.03 : 0), y, W]);
    k.box('beam', [-H + 0.1, y - 0.16, -W + 0.1], [H - 0.1, y - 0.11, W - 0.1], 0.7);
    for (const z of [-W + 0.55, W - 0.55]) k.box('rust', [-H + 0.1, y - 0.62, z - 0.12], [H - 0.1, y - 0.16, z + 0.12], 0.85);
    for (let i = 0; i <= legs; i++) {
      k.box('rust', [lx(i) - 0.1, y - 0.55, -W + 0.1], [lx(i) + 0.1, y - 0.16, W - 0.1], 0.75);
      for (const z of [-W + 0.55, W - 0.55]) {
        k.part('leg', 'rust', () => boxes([[0, 0, 0, 0.1, 1, 0.34], [0.15, 0, 0, 0.06, 1, 0.4], [-0.15, 0, 0, 0.06, 1, 0.4]]).scale(1, y - 0.6 - lane, 1).translate(0, (y - 0.6 - lane) / 2, 0), lx(i), lane, z);
        k.part('footing', 'kerb', () => new THREE.BoxGeometry(0.85, 0.62, 0.85).translate(0, 0.31, 0), lx(i), lane, z);
      }
    }
    // 外側直立木板，長短不一
    if (fine) {
      const edge = (x: number, z: number, i: number, turn: number) => k.part(`board${i % 3}`, `board${i % 3}`, () => new THREE.BoxGeometry(0.19, 0.6 - 0.05 * (i % 3), 0.05).translate(0, -0.3 + 0.025 * (i % 3), 0), x, y - 0.03, z, turn);
      const m = Math.floor((2 * H) / 0.21), q = Math.floor((2 * W) / 0.21);
      for (const s of [-1, 1]) {
        for (let i = 0; i < m; i++) edge(-H + (2 * H * (i + 0.5)) / m, s * (W + 0.03), (i * 7 + (i >> 2)) % 5, 0);
        for (let i = 0; i < q; i++) edge(s * (H + 0.03), -W + (2 * W * (i + 0.5)) / q, (i * 7 + (i >> 2)) % 5, Math.PI / 2);
      }
    } else k.box('board0', [-H - 0.04, y - 0.6, -W - 0.04], [H + 0.04, y - 0.04, W + 0.04]);
    // 欄杆：木柱、五道細鐵桿與扶手
    const fence = (ax: number, az: number, bx: number, bz: number) => {
      const long = Math.hypot(bx - ax, bz - az), turn = -Math.atan2(bz - az, bx - ax), m = Math.round(long / 1.2);
      const bar = (mat: string, h: number, t: number, w: number) => k.add(mat, new THREE.BoxGeometry(long, t, w).rotateY(turn).translate((ax + bx) / 2, y + h, (az + bz) / 2));
      bar('cap', 1.12, 0.06, 0.13);
      for (let i = 1; i <= (fine ? 5 : 2); i++) bar('rod', (1.08 * i) / (fine ? 6 : 3), 0.025, 0.025);
      if (fine) for (let i = 0; i <= m; i++) k.part('railPost', 'post', () => new THREE.BoxGeometry(0.09, 1.12, 0.12).translate(0, 0.56, 0), ax + ((bx - ax) * i) / m, y - 0.02, az + ((bz - az) * i) / m, turn);
    };
    for (const s of [-1, 1]) { fence(-H, s * (W - 0.08), H, s * (W - 0.08)); fence(s * (H - 0.08), -W, s * (H - 0.08), W); }

    // ---- 走道：兩端回到校園地坪 ----
    const ramp = 6, stepX = x1 - 1.4;
    k.box('lane', [x0 + ramp, base, z0], [stepX, lane, z1]);
    k.add('lane', slope([[x0, base], [x0 + ramp, base], [x0 + ramp, lane], [x0, 0.02]], z1 - z0).translate(0, 0, (z0 + z1) / 2));
    for (let i = 0; i < 4; i++) k.box('kerb', [stepX + 0.35 * i, base, z0], [x1, lane * (1 - (i + 1) / 4) + 0.02, z1]);
    k.box('line', [x0 + ramp, lane, z0 + 1.15], [stepX, lane + 0.012, z0 + 1.25]);
    k.box('line', [-H, lane, -W + 0.02], [H, lane + 0.012, -W + 0.1]);
    k.box('beam', [x0 + ramp, lane, z0 + 0.12], [stepX, lane + 0.014, z0 + 0.5]);
    // 往仁愛樓的斜坡缺口，平時以鐵鏈圍住
    k.add('pebble', slope([[z0, base], [zr, base], [zr, 0.1], [z0, lane]], g1 - g0).rotateY(-Math.PI / 2).translate((g0 + g1) / 2, 0, 0));
    const chain = z0 + 0.1;
    for (let i = 0; i < 8; i++) {
      const at = (t: number) => new THREE.Vector3(g0 + (g1 - g0) * t, 0.42 - 1.4 * t * (1 - t), chain), a = at(i / 8), c = at((i + 1) / 8);
      k.add('rod', new THREE.BoxGeometry(a.distanceTo(c), 0.035, 0.035).rotateZ(Math.atan2(c.y - a.y, c.x - a.x)).translate((a.x + c.x) / 2, (a.y + c.y) / 2, chain));
    }
    for (const x of [g0, g1]) for (let i = 0; i < 4; i++) {
      const s = x === g0 ? -1 : 1;
      k.part('delineator', 'cone', () => new THREE.CylinderGeometry(0.045, 0.06, 0.75, 10).translate(0, 0.375, 0), x + s * 0.12, 0.12, z0 - 0.7 - i * 1.25);
      if (fine) for (const h of [0.42, 0.6]) k.part('band', 'white', () => new THREE.CylinderGeometry(0.056, 0.058, 0.09, 10), x + s * 0.12, 0.12 + h, z0 - 0.7 - i * 1.25);
    }

    // ---- 走道與停車區之間的矮牆與波形欄杆 ----
    const kerb = (a: number, c: number) => {
      k.box('kerb', [a, base, z0 - 0.25], [c, 0.14, z0]);
      const m = Math.max(1, Math.round((c - a) / 2));
      for (const h of [0.95, 0.24]) k.box('rod', [a, 0.14 + h - 0.03, z0 - 0.16], [c, 0.14 + h + 0.03, z0 - 0.09]);
      if (!fine) return;
      for (let i = 0; i <= m; i++) {
        const x = a + ((c - a) * i) / m;
        k.part('kerbPost', 'rod', () => new THREE.BoxGeometry(0.1, 1.02, 0.1).translate(0, 0.51, 0), Math.min(c - 0.05, Math.max(a + 0.05, x)), 0.14, z0 - 0.125);
        if (i < m) {
          k.part('rib', 'kerb', () => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.24, 0), new THREE.Vector2(0.06, 0.68), new THREE.Vector2(0, 0.68)]), { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11).rotateY(-Math.PI / 2), x + 1, lane, z0);
          for (let j = 1; j < 9; j++) k.part('wave', 'rod', () => {
            const p = Array.from({ length: 7 }, (_, q) => new THREE.Vector3(0.05 * Math.sin((q / 6) * Math.PI * 2), 0.24 + (0.71 * q) / 6, 0));
            return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 8, 0.013, 4);
          }, x + ((c - a) / m) * (j / 9), 0.14, z0 - 0.125);
        }
      }
    };
    kerb(x0 + ramp, g0);
    kerb(g1, stepX);
    k.box('kerb', [x0, base, z0 - 0.25], [x0 + ramp, 0.14, z0]);
    k.box('kerb', [stepX, base, z0 - 0.25], [x1, 0.14, z0]);
    for (const x of [g0, g1]) k.box('kerb', [x === g0 ? x - 0.25 : x, base, zr], [x === g0 ? x : x + 0.25, 0.14, z0]);

    // ---- 海側圍籬與藤蔓 ----
    const f0 = -H - 1, f1 = H + 0.5, zf = z1 - 0.15, high = 2.3;
    k.box('kerb', [x0, base, z1 - 0.3], [x1, 0.08, z1]);
    for (const h of [0.2, high - 0.1]) k.box('rod', [f0, h - 0.03, zf - 0.03], [f1, h + 0.03, zf + 0.03]);
    const bars = fine ? Math.round((f1 - f0) / 0.22) : 24;
    for (let i = 0; i <= bars; i++) k.part('fenceBar', 'rod', () => new THREE.BoxGeometry(0.03, high, 0.03).translate(0, high / 2, 0), f0 + ((f1 - f0) * i) / bars, 0.05, zf);
    const vines = fine ? 150 : 50;
    for (let i = 0; i < vines; i++) {
      const r = (q: number) => { const v = Math.sin(i * q + q) * 43758.5; return v - Math.floor(v); };
      k.part('vine', 'leaf', () => new THREE.IcosahedronGeometry(0.62, 1).scale(1, 0.75, 0.42), f0 + ((f1 - f0) * (i + r(12.9))) / vines, 0.7 + 2.1 * Math.sqrt(r(78.2)), zf + 0.12 + 0.2 * r(37.7), 0.3 * r(5.1), 0.75 + (fine ? 0.6 : 1.3) * r(51.3));
    }

    // ---- 停放的腳踏車（示意） ----
    if (fine) for (let i = 0; i < legs; i++) for (let j = 0; j < 5; j++) {
      if ((i * 5 + j) % 4 === 3) continue;
      const x = lx(i) + 0.9 + (step - 1.8) * (j / 4), z = -W + 2.1, turn = Math.PI / 2 + 0.35;
      k.part('wheels', 'tyre', () => {
        const w = [-0.52, 0.52].map((u) => new THREE.TorusGeometry(0.31, 0.022, 4, 14).translate(u, 0.33, 0).toNonIndexed());
        const g = new THREE.BufferGeometry();
        for (const a of ['position', 'normal']) g.setAttribute(a, new THREE.Float32BufferAttribute(w.flatMap((v) => [...v.getAttribute(a).array]), 3));
        return g;
      }, x, lane, z, turn);
      k.part(`frame${j % 2}`, j % 2 ? 'accent' : 'white', () => boxes([[0.05, 0.72, 0, 0.62, 0.04, 0.04], [-0.2, 0.55, 0, 0.04, 0.55, 0.04], [0.42, 0.62, 0, 0.04, 0.62, 0.04], [-0.36, 0.33, 0, 0.36, 0.035, 0.04], [-0.2, 0.86, 0, 0.24, 0.05, 0.12], [0.4, 0.95, 0, 0.04, 0.04, 0.5]]), x, lane, z, turn);
    }

    // 平台與人行道之間的波浪矮牆
    const seg = fine ? 80 : 20, L = H + 6, crest = (x: number) => 0.62 + 0.22 * Math.sin(x * 0.85) + 0.1 * Math.sin(x * 0.4 + 1), pts = Array.from({ length: seg + 1 }, (_, i) => -L + (2 * L * i) / seg);
    k.add('white', new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-L, base), new THREE.Vector2(L, base), ...[...pts].reverse().map((x) => new THREE.Vector2(x, crest(x)))]), { depth: 0.3, bevelEnabled: false }).translate(0, 0, wallZ - 0.15));
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = make(false);
  lod.addLevel(make(true), 0);
  lod.addLevel(far, 150, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
