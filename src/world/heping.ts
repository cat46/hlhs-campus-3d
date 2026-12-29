import * as THREE from 'three';
import type { Building, HepingDetail, Point } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { boxes, Kit, type Hole, type Shade } from './kit.ts';
import { offset, prism } from './shapes.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/**
 * 和平樓。區域座標：X 沿長向（正向為海側圓弧端），Z 正向為校內、負向為路側。
 * 高度以 1 樓地板為 0，再依 plinth 抬高。尺寸來自 campus.json，皆為照片與地圖推估。
 */
export function buildHeping(b: Building, d: HepingDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const slab = size('slab'), F = size('clearHeight') + slab, top = 4 * F, base = -size('plinth'), bay = size('bay');
  const L = -size('length') / 2, R = -L, S = size('depth') / 2, line = S - size('corridorWidth'), r = size('drumRadius'), c = R - r;
  const fin = c - size('drumStraight'), west = L + size('endGap'), over = size('canopyHeight'), reach = size('balconyDepth'), ring = r + size('terraceDepth');
  const grid = Array.from({ length: 16 }, (_, i) => fin - bay * i).filter((x) => x > west + 1);
  const [bridge0, bridge1] = [fin - 7 * bay, fin - 6 * bay], block = grid[9]! - 0.8, tower = [grid[12]! - 1.4, grid[11]!] as const;
  const materials = { ...palette(b.color), turf: rainable(flat('#aebd9b')), granite: flat('#b9bbba'), mosaic: flat('#a3c6cf'), teal: flat('#a3cfc4', { roughness: 0.22 }), rail: flat('#e9e9e5', { roughness: 0.6 }), ivy: flat('#7f9372') };

  /** 圓弧端的 U 形輪廓：直段接半圓 */
  const drum = (rad: number, x0 = fin, n = 24): Point[] => [[x0, rad], ...Array.from({ length: n + 1 }, (_, i): Point => { const a = Math.PI / 2 - (Math.PI * i) / n; return [c + rad * Math.cos(a), rad * Math.sin(a)]; }), [x0, -rad]];
  const z = (v: number) => -v;

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI;
    const { window, slope, columnAt, rail } = trim(k, fine, F);
    const under = (y: number): Shade => (_x, yy) => (yy < y ? 0.76 : 1);
    const post = (x: number, zz: number, y0: number, y1: number, w = 0.55) => k.part(`post${(y1 - y0).toFixed(2)}-${w}`, 'granite', () => new THREE.BoxGeometry(w, y1 - y0, w).translate(0, (y1 - y0) / 2, 0), x, y0, zz);
    /** 沿 X 的外掛梯，中間有一段平台；由高往低 */
    const flight = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) => {
      const n = Math.round(Math.abs(y1 - y0) / 0.17 / 2) * 2, mid = 0.9, dir = Math.sign(x1 - x0), tread = (Math.abs(x1 - x0) - mid) / n, rise = (y1 - y0) / n;
      const at = (i: number) => x0 + dir * (tread * i + (i > n / 2 ? mid : 0));
      for (let i = 0; i < n; i++) { const y = y0 + rise * (rise < 0 ? i + 1 : i + 1); k.box('concrete', [at(i) + (i === n / 2 ? dir * mid : 0), y - 0.2, z0], [at(i + 1), y, z1], 0.95); }
      const my = (y0 + y1) / 2, a = x0 + dir * tread * (n / 2), e = a + dir * mid;
      k.box('concrete', [a, my - 0.3, z0], [e, my, z1], 0.95);
      const line2: [number, number][] = [[x0, y0], [a, my], [e, my], [x1, y1]];
      for (const s of [z0, z1]) {
        k.add('granite', slope([...line2.map(([x, y]): [number, number] => [x, y + 0.14]), ...[...line2].reverse().map(([x, y]): [number, number] => [x, y - 0.42])], 0.14).translate(0, 0, s));
        line2.slice(1).forEach(([x, y], i) => rail(line2[i]![0], s, x, s, line2[i]![1] + 0.1, y + 0.1));
      }
    };
    /** 外挑陽台：斜切角、白欄杆 */
    const balcony = (x0: number, x1: number, y: number, cut0: number, cut1: number, open = false) => {
      const e = S + reach, pts: [number, number][] = [[x0, S - 0.1], [x0 + cut0, e], [x1 - cut1, e], [x1, S - 0.1]];
      k.add('granite', prism(pts.map(([x, zz]): Point => [x, z(zz)]), y - 0.62, y + 0.12), under(y - 0.4));
      k.add('white', prism(pts.map(([x, zz]): Point => [x + (x < (x0 + x1) / 2 ? 0.2 : -0.2), z(zz - 0.2)]), y - 0.64, y - 0.6), 0.86);
      rail(x0, S, x0 + cut0, e - 0.08, y + 0.1);
      rail(x0 + cut0, e - 0.08, x1 - cut1, e - 0.08, y + 0.1);
      if (!open) rail(x1 - cut1, e - 0.08, x1, S, y + 0.1);
    };

    // ---- 主體：樓板、柱列、走廊牆 ----
    k.box('terrazzo', [west, base, -S], [fin, 0, S], 0.95);
    for (let f = 1; f <= 4; f++) k.box('white', [west, F * f - slab, -S + 0.05], [fin, F * f, S - 0.05], under(F * f - 0.1));
    k.box('roof', [west + 0.3, top, -S + 0.3], [fin - 0.2, top + 0.05, S - 0.35]);
    for (const x of grid) if (x > tower[1] - 0.1 || x < tower[0]) post(x, S - 0.27, base, top - slab);
    for (let f = 0; f < 4; f++) {
      const y = F * f, holes: Hole[] = [];
      const xs = [...grid, west];
      xs.slice(1).forEach((x0, i) => {
        const x1 = xs[i]!, m = (x0 + x1) / 2;
        if (x1 - x0 < 3) return;
        const door = i % 3 === 2;
        if (door) {
          holes.push({ x: m - 1.35, y: y + 0.02, w: 1, h: 2.4 }, { x: m - 0.1, y: y + 0.95, w: 1.5, h: 1.5 });
          k.part('hdoor', 'steel', () => new THREE.BoxGeometry(1, 2.4, 0.06), m - 0.85, y + 1.22, line);
          window(m + 0.65, y + 0.95, 1.5, 1.5, line, 'glass', 0, 2, 2);
        } else {
          holes.push({ x: m - 1.3, y: y + 0.95, w: 2.6, h: 1.5 });
          window(m, y + 0.95, 2.6, 1.5, line, 'glass', 0, 3, 2);
        }
        if (!f && fine) k.box('mosaic', [door ? m - 0.3 : x0 + 0.1, 0.02, line + 0.1], [x1 - 0.1, 0.85, line + 0.13], 0.9);
      });
      k.wall('granite', west, fin, y, y + F, line, 0.2, holes, (_x, yy) => 0.94 - 0.12 * ((((yy % F) + F) % F) / F));
      // 走廊外緣：梁與實牆欄板
      if (!f) continue;
      xs.slice(1).forEach((x0, i) => {
        const x1 = xs[i]!, m = (x0 + x1) / 2;
        k.box('granite', [x0, y - 0.55, S - 0.2], [x1, y + 0.05, S]);
        if (m > tower[0] && m < tower[1]) return;
        const onBalcony = (m > bridge1 && m < bridge1 + 4.8) || (f > 1 && m > 11 && m < 17) || (f === 1 && m > 8 && m < 14) || (m > grid[10]! && m < grid[8]!) || (f === 1 && m > bridge0 && m < bridge1);
        if (onBalcony) return;
        k.box('granite', [x0, y, S - 0.18], [x1, y + 0.95, S - 0.02]);
        k.box('tan', [x0, y + 0.95, S - 0.22], [x1, y + 1.02, S + 0.02]);
      });
    }
    // 屋頂校內側欄杆
    k.box('granite', [tower[1], top - 0.55, S - 0.2], [fin, top + 0.25, S]);
    rail(bridge1 + 4.8, S - 0.1, fin - 0.2, S - 0.1, top + 0.2);
    rail(tower[1], S - 0.1, bridge1, S - 0.1, top + 0.2);

    // ---- 校內側：外掛折梯與陽台 ----
    const a0 = bridge1 + 0.1, a1 = a0 + 4.8, b0 = a1 + 7.4, b1 = b0 + 5.4, zi = S + 0.12, zo = S + reach - 0.12;
    for (const f of [1, 2, 3, 4]) balcony(a0, a1, F * f, 0.5, 0, f > 2);
    for (const f of [1, 2]) k.box('granite', [a1 - 0.06, F * f + 0.1, S], [a1 + 0.06, F * f + 0.3, S + reach]);
    rail(a1, S, a1, S + reach - 0.08, F * 2 + 0.1);
    rail(a1, S, a1, S + reach - 0.08, F + 0.1);
    balcony(b0, b1, F * 3, 0, 0.5);
    balcony(b0, b0 + 3.2, F * 2, 0, 0, true);
    balcony(a1 + 4, b0 + 1.6, F, 0.4, 0.4);
    flight(a1, top, b0, F * 3, zi, zo);
    flight(a1, F * 3, b0, F * 2, zi, zo);
    flight(b0 + 3.2, F * 2, fin + 1.1, F, zi, zo);
    flight(fin + 0.5, F, fin - 7.2, 0, zi, zo);
    // 西北段外挑陽台與波浪形欄板
    const [g0, g1] = [grid[10]! + 0.1, grid[8]! - 0.6];
    for (const f of [1, 2, 3]) balcony(g0, g1, F * f, 0.7, 0.7);
    const lobes = (w: number, h: number) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, h * 0.55);
      s.bezierCurveTo(w, h * 0.95, w * 0.62, h * 1.02, w * 0.55, h * 0.72);
      s.bezierCurveTo(w * 0.45, h * 1.2, 0, h * 1.15, 0, h * 0.6);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false, curveSegments: fine ? 10 : 4 });
    };
    for (const f of [1, 2]) k.add('tan', lobes(grid[10]! - tower[1] - 0.1, 1.6).translate(tower[1], F * f - 0.4, S));
    k.add('tan', lobes(4.8, 2.2).translate(grid[10]! - 2.4, base, S + 2.8));
    // 樓梯塔與爬藤
    // 外殼中空，各樓走廊由內側穿過；塔內是電梯與廁所（校方確認），位置待照片
    k.box('granite', [tower[0], base, S - 0.1], [tower[1], top - slab, S + 0.35], 0.95);
    k.box('granite', [tower[0], top - slab, line + 0.1], [tower[1], top + over, S + 0.35], 0.95);
    for (const x of [tower[0] + 0.12, tower[1] - 0.12]) k.sideWall('granite', line + 0.1, S - 0.05, base, top - slab, x, 0.24, [0, 1, 2, 3].map((f) => ({ x: line + 0.25, y: F * f + 0.02, w: S - 0.6 - line, h: 2.75 })), 0.95);
    for (const f of [0, 1, 2, 3]) k.box('dark', [tower[0] + 0.5, F * f + 1.2, S + 0.3], [tower[0] + 0.95, F * f + 2.7, S + 0.37]);
    if (fine) for (const [x0, x1, y0, y1, n] of [[tower[0] + 1.2, tower[1], 0.5, top + 1, 84], [tower[1], grid[10]!, F, F * 3.4, 34], [g0 + 0.6, g1 - 2, F * 3 - 0.5, F * 3 + 0.1, 16]] as const)
      for (let i = 0; i < n; i++) {
        const u = (i * 0.618034) % 1, v = (i + 0.5) / n, out = x0 > tower[1] + 0.2 ? S + reach : S + (x0 === tower[1] ? 0.26 : 0.38);
        k.part('ivy', 'ivy', () => new THREE.IcosahedronGeometry(0.62, 2).scale(1, 0.9, 0.24), x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, out, 0, 0.75 + 0.5 * ((i * 0.377) % 1));
      }

    // ---- 與仁愛樓之間的兩層連橋 ----
    const far = size('bridgeLength') + S;
    for (const x of [bridge0 + 0.3, bridge1 - 0.3]) for (const zz of [S + 1.4, far - 0.9]) post(x, zz, base, F * 2 - 0.35, 0.6);
    for (const [y, e] of [[F, far], [F * 2, far - 1.2]] as const) {
      k.box('granite', [bridge0, y - 0.45, S - 0.1], [bridge1, y, e], under(y - 0.2));
      for (const x of [bridge0, bridge1]) {
        k.sideWall('granite', S, e, y - 0.5, y + 1, x, 0.18);
        k.box('tan', [x - 0.13, y + 1, S], [x + 0.13, y + 1.08, e]);
      }
    }
    k.box('terrazzo', [bridge0 - 0.4, base, S], [bridge1 + 0.4, base + 0.14, far]);

    // ---- 信義樓側：各層短廊 ----
    k.box('terrazzo', [L - 0.1, base, -0.4], [west, 0, S], 0.95);
    for (const f of [1, 2, 3]) {
      k.box('white', [L - 0.1, F * f - slab, -0.4], [west, F * f, S], under(F * f - 0.1));
      for (const zz of [-0.4, S - 0.1]) k.box('granite', [L - 0.1, F * f - 0.5, zz - 0.09], [west, F * f + 1, zz + 0.09]);
    }
    k.box('white', [L - 0.1, top - slab, -0.4], [west, top, S], 0.9);

    // ---- 路側：灰牆高窗、內凹陽台、水藍磁磚 ----
    const high = top + over, strips: Hole[] = [];
    for (let f = 0; f < 5; f++) {
      const y = F * f;
      for (const [m, w] of [[west + 4.4, 5.2], [west + 10.4, 3.2]] as const) { strips.push({ x: m - w / 2, y: y + 1.95, w, h: 0.75 }); window(m, y + 1.95, w, 0.75, -S, 'glass', 0, Math.round(w / 0.8)); }
      strips.push({ x: block - 3.9, y: y + 0.9, w: 3, h: 1.8 });
      window(block - 2.4, y + 0.9, 3, 1.8, -S, 'glass', 0, 3, 2);
      if (f < 4) k.box('white', [west + 0.6, y + 2.95, -S - 0.32], [west + 12.8, y + 3.12, -S - 0.05]);
      if (f < 4) k.box('white', [west - 0.32, y + 2.95, -S - 0.32], [west - 0.05, y + 3.12, -1]);
    }
    k.wall('granite', west, block, base, high, -S, 0.24, strips);
    const side: Hole[] = [0, 1, 2, 3, 4].map((f) => ({ x: -S + 1.2, y: F * f + 1.95, w: 3, h: 0.75 }));
    // 1 至 4 樓走廊都與信義樓相通（校方確認），開口寬度為示意
    const through: Hole[] = [0, 1, 2, 3].map((f) => ({ x: line + 0.12, y: F * f + 0.02, w: S - 0.55 - line - 0.12, h: 2.75 }));
    k.sideWall('granite', -S, S - 0.3, base, top, west, 0.24, [...side.slice(0, 4), ...through]);
    k.sideWall('granite', -S, 1.4, top, high, west, 0.24, side.slice(4));
    for (const h of side) window(west, h.y, 3, 0.75, h.x + 1.5, 'glass', P / 2, 4);
    k.sideWall('granite', -S, 1.4, top, high, block, 0.24);
    k.wall('granite', west, block, top, high, 1.4, 0.24);
    // 磁磚量體：三折面，1 樓退縮
    const [m0, m1] = [fin - 18, fin - 7.6], deep = size('mosaicDepth');
    const face: [number, number][] = [[m0, -S - deep * 0.55], [m0 + 3.4, -S - deep], [m1 - 3.4, -S - deep], [m1, -S - deep * 0.55]];
    k.add('mosaic', prism([[m0, z(-S + 1.4)], ...face.map(([x, zz]): Point => [x, z(zz)]), [m1, z(-S + 1.4)]], F - 0.5, top + 0.35), (_x, y) => (y < F ? 0.75 : 1));
    face.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = face[i]!, turn = -Math.atan2(z1 - z0, x1 - x0);
      for (const f of [1, 2, 3]) {
        window((x0 + x1) / 2, F * f + 0.85, 2.3, 1.75, (z0 + z1) / 2, 'glass', turn, 2, 2);
        k.part('sill', 'white', () => new THREE.BoxGeometry(2.6, 0.1, 0.4), (x0 + x1) / 2, F * f + 0.75, (z0 + z1) / 2, turn);
      }
    });
    // 內凹牆與波浪陽台
    const back = -S + 1.4;
    const recess = (x0: number, x1: number) => {
      const n = Math.max(1, Math.round((x1 - x0) / 3.8)), w = (x1 - x0) / n;
      for (let f = 0; f < 4; f++) {
        const y = F * f, holes: Hole[] = [];
        for (let i = 0; i < n; i++) { const m = x0 + w * (i + 0.5); holes.push({ x: m - 1.2, y: y + 0.85, w: 2.4, h: 1.6 }); window(m, y + 0.85, 2.4, 1.6, back, 'glass', 0, 3, 2); }
        k.wall('granite', x0, x1, y ? y : base, y + F, back, 0.2, holes, (_x, yy) => 0.92 - 0.12 * ((((yy % F) + F) % F) / F));
        if (!f) continue;
        const wave = (t: number) => -S - 0.15 - 0.75 * Math.sin(P * t) ** 2, steps = fine ? 16 : 6;
        const edge = Array.from({ length: steps + 1 }, (_, i): Point => [x0 + ((x1 - x0) * i) / steps, z(wave(((i / steps) * n) % 1.0001))]);
        const inner = [...edge].reverse().map(([x, v]): Point => [x, v - 0.16]);
        k.add('white', prism([...edge.map(([x, v]): Point => [x, v - 0.06]), [x1, z(back)], [x0, z(back)]], y - slab, y), under(y - 0.1));
        k.add('granite', prism([...edge, ...inner], y - 0.45, y + 0.9));
        k.add('white', prism([...edge.map(([x, v]): Point => [x, v + 0.05]), ...inner.map(([x, v]): Point => [x, v - 0.05])], y + 0.9, y + 1));
      }
      for (let i = 0; i <= n; i++) post(x0 + w * i, -S + 0.2, base, top - slab, 0.45);
    };
    recess(block, m0);
    recess(m1, fin);
    k.wall('granite', m0, m1, base, F - 0.4, back - 0.02, 0.2, [0, 1, 2].map((i) => ({ x: m0 + 0.7 + i * 3.3, y: 0.85, w: 2.4, h: 1.6 })), 0.88);
    for (const i of [0, 1, 2]) window(m0 + 1.9 + i * 3.3, 0.85, 2.4, 1.6, back, 'glass', 0, 3, 2);

    // ---- 海側圓弧端 ----
    for (const s of [-1, 1]) k.box('granite', [fin - 0.22, base, s * (S - 0.4)], [fin + 0.22, high, s * (r + 0.35)]);
    k.box('granite', [fin - 0.15, 0, -S], [fin + 0.15, top, S]);
    const n = fine ? 24 : 12, step = (P * r) / 24, straight = Math.round((c - fin) / step);
    for (const f of [1, 2, 3]) {
      const y = F * f, lo = y + (f === 1 ? 0.1 : 0.45), hi = y + F - 0.5;
      k.add('white', prism(drum(r, fin, n), hi, y + F + 0.45));
      if (f === 1) k.add('white', prism(drum(r, fin, n), y - 0.1, lo));
      k.add('teal', prism(drum(r - 0.14, fin, n), lo, hi), (_x, yy) => 0.86 + (0.14 * (hi - yy)) / (hi - lo));
      if (!fine) continue;
      const tag = (hi - lo).toFixed(2), bar = (x: number, zz: number, a: number) => k.part(`mull${tag}`, 'white', () => new THREE.BoxGeometry(0.12, hi - lo, 0.07).translate(0, (hi - lo) / 2, 0), x, lo, zz, a);
      for (let i = 0; i <= 24; i++) { const a = P / 2 - (P * i) / 24; bar(c + (r - 0.1) * Math.cos(a), (r - 0.1) * Math.sin(a), -a); }
      for (let i = 0; i < straight; i++) for (const s of [-1, 1]) bar(fin + 0.3 + ((c - fin - 0.3) * i) / straight, s * (r - 0.1), P / 2);
      k.add('white', prism(drum(r - 0.07, fin, n), lo + (hi - lo) * 0.7, lo + (hi - lo) * 0.7 + 0.07));
    }
    // 2 樓環狀平台與 1 樓外牆
    k.add('granite', prism(drum(ring, fin, n), F - 0.45, F), under(F - 0.2));
    k.add('granite', prism(drum(ring - 0.25, fin, n), base, F - 0.4), 0.95);
    const arc = (rad: number, a0: number, a1: number, y: number, m = 14) => { for (let i = 0; i < m; i++) { const [p, q] = [a0 + ((a1 - a0) * i) / m, a0 + ((a1 - a0) * (i + 1)) / m]; rail(c + rad * Math.cos(p), rad * Math.sin(p), c + rad * Math.cos(q), rad * Math.sin(q), y); } };
    const stairX = [c + 0.6, c + 0.6 + size('grandStairWidth')] as const, leave = 0.12;
    arc(ring - 0.1, leave, -P / 2, F);
    rail(fin, -(ring - 0.1), c, -(ring - 0.1), F);
    rail(fin + 1.3, ring - 0.1, c, ring - 0.1, F);
    for (const a of [0.1, -0.42, -0.95, -1.35]) window(c + (ring - 0.24) * Math.cos(a), 0.7, 2.7, 1.9, (ring - 0.24) * Math.sin(a), 'teal', P / 2 - a, 4, 2);
    // 米色門面與玻璃門
    k.box('tan', [fin + 0.8, base, ring - 0.3], [c - 0.4, F - 0.46, ring - 0.16]);
    window(fin + 3.2, 0, 2.3, 2.5, ring - 0.14, 'curtain', 0, 3, 2);
    for (let i = 0; i < 3; i++) k.box('concrete', [fin - 0.6, base, ring - 0.2], [c, base + 0.133 * (3 - i), ring + 0.7 + 0.35 * i]);
    // 5 樓露台：圓柱、放射梁、弧形屋簷
    k.add('roof', prism(drum(r - 0.3, fin, n), top + 0.1, top + 0.2));
    arc(r - 0.12, P / 2, -P / 2, top + 0.4, 18);
    for (const s of [-1, 1]) rail(fin + 0.3, s * (r - 0.12), c, s * (r - 0.12), top + 0.4);
    const spot: [number, number, number][] = [...[-1, -0.6, -0.2, 0.2, 0.6, 1].map((t): [number, number, number] => { const a = (t * P) / 2; return [c + (r - 1.3) * Math.cos(a), (r - 1.3) * Math.sin(a), -a]; })];
    for (const [x, zz, a] of spot) {
      k.part('drumCol', 'white', () => new THREE.CylinderGeometry(0.3, 0.3, over, 14).translate(0, over / 2, 0), x, top, zz);
      if (fine) k.part('drumBeam', 'white', () => new THREE.BoxGeometry(4.6, 0.32, 0.26), x - 0.6 * Math.cos(-a), high - 0.16, zz - 0.6 * Math.sin(-a), a);
    }
    const far2 = r + size('canopyReach'), m = 40;
    // 屋簷沿路側以波浪線延伸到西北量體
    const wavy = Array.from({ length: m + 1 }, (_, i): Point => { const t = i / m, x = block + (c - block) * t, u = THREE.MathUtils.smoothstep(t, 0.6, 1); return [x, (S + 1.5 + 0.85 * Math.cos(t * P * 3.2)) * (1 - u) + far2 * u]; });
    const roofLine: Point[] = [...wavy, ...drum(far2, fin, 28).slice(2), [fin, 1], [block, 1]];
    k.add('white', prism(roofLine, high, high + 0.12), 0.88);
    k.add('concrete', prism(roofLine, high + 0.12, high + 0.42));
    k.add('accent', prism(roofLine, high + 0.42, high + 0.5));
    k.add('roof', prism(offset(roofLine, -0.35), high + 0.42, high + 0.54));
    for (let x = fin - 4; x > block + 2; x -= 5) { k.part('deckCol', 'white', () => new THREE.CylinderGeometry(0.22, 0.22, over, 12).translate(0, over / 2, 0), x, top, -S + 0.6); columnAt(x, 0.2, high, 0.4, top); if (fine) k.box('white', [x - 0.13, high - 0.3, -S - 0.9], [x + 0.13, high, 0.4]); }
    k.wall('white', block, m0, top - 0.3, top + 0.5, -S - 0.05, 0.2);
    k.wall('white', m1, fin, top - 0.3, top + 0.5, -S - 0.05, 0.2);
    rail(block, -S - 0.05, m0, -S - 0.05, top + 0.45);
    rail(m1, -S - 0.05, fin - 0.2, -S - 0.05, top + 0.45);
    face.slice(1).forEach(([x1, z1], i) => rail(face[i]![0], face[i]![1] + 0.1, x1, z1 + 0.1, top + 0.3));
    // 西北量體的弧形屋簷
    const crown: Point[] = Array.from({ length: 17 }, (_, i): Point => { const t = i / 16; return [west - 1.6 + (block + 0.6 - west + 1.6) * t, S + 0.7 + 1.5 * Math.sin(P * Math.min(1, 0.25 + 0.75 * t))]; });
    const cap: Point[] = [...crown, [block + 0.6, -2.4], [west - 0.8, -2.4], [west - 1.7, 1]];
    k.add('white', prism(cap, high + 0.02, high + 0.2), 0.88);
    k.add('concrete', prism(cap, high + 0.2, high + 0.55));
    k.add('accent', prism(cap, high + 0.55, high + 0.63));
    k.add('turf', prism(offset(cap, -0.35), high + 0.55, high + 0.67));
    // 頂樓露台的草地花台
    { const w = fin - 1.5 - (block + 2.5); for (const [a, c] of [[0, 0.45], [0.55, 1]] as const) { k.box('concrete', [block + 2.5 + w * a, top, -3.9], [block + 2.5 + w * c, top + 0.3, -0.9]); k.box('turf', [block + 2.7 + w * a, top + 0.25, -3.7], [block + 2.3 + w * c, top + 0.42, -1.1]); } }

    // ---- 大階梯：由校門側往上到 2 樓平台 ----
    const [s0, s1] = stairX, landing = ring * 0.86, steps = Math.round((F - base) / 0.165), run = 0.34;
    const mid = (s0 + s1) / 2;
    // 平台往階梯頂端延伸
    k.box('granite', [s0, base, 1], [s1, F, landing], 0.95);
    k.box('terrazzo', [s0, F, 1], [s1, F + 0.02, landing]);
    for (let i = 0; i < steps; i++) k.box('concrete', [s0, base, landing + run * i], [s1, F - ((F - base) * (i + 1)) / steps, landing + run * (i + 1)], 0.96);
    const foot = landing + run * steps;
    for (const x of [s1]) {
      k.add('granite', slope([[-landing, F + 0.12], [-foot, base + 0.25], [-foot, base], [-landing, base]], 0.24).rotateY(P / 2).translate(x, 0, 0));
      rail(x, landing, x, foot, F + 0.1, base + 0.2);
      rail(x, landing, x, 1, F);
    }
    rail(c + (ring - 0.1) * Math.cos(leave), (ring - 0.1) * Math.sin(leave), s1, 1, F);
    // 階梯左側的斜板與中央花台、燈柱
    k.add('stone', slope([[-(ring - 0.4), F], [-(foot - 1.2), base + 0.1], [-(foot - 1.2), base], [-(ring - 0.4), F - 0.4]], 2.4).rotateY(P / 2).translate(s0 - 1.3, 0, 0));
    for (const o of [-2.4, 0]) k.add('granite', slope([[-(ring - 0.4), F + 0.16], [-(foot - 1.2), base + 0.26], [-(foot - 1.2), base], [-(ring - 0.4), F - 0.5]], 0.16).rotateY(P / 2).translate(s0 - 0.1 + o, 0, 0));
    k.box('granite', [mid - 0.8, base, foot - 3.6], [mid + 0.8, base + 1.7, foot - 1.2]);
    [[mid - 1.1, foot - 0.4], [mid - 0.3, foot - 3.8], [mid + 0.7, foot - 5.8]].forEach(([x, zz]) => {
      const y = base + Math.max(0, ((foot - zz!) / run) * ((F - base) / steps));
      k.part('lamp', 'rail', () => boxes([[0, 1.5, 0, 0.09, 3, 0.09], [0, 3.2, 0, 0.26, 0.5, 0.26]]), x!, y, zz!);
    });

    // ---- 忠孝樓東北端往信義樓的連廊 ----
    const [w0, w1, z0, z1] = d.court, y2 = size('courtLinkHeight') + base;
    const climb = (size('courtLinkEnd') - size('courtLinkHeight')) / (z1 - z0);
    k.warp = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, -climb, climb * z1, 0, 0, 1, 0, 0, 0, 0, 1);
    k.box('white', [w0, y2 - 0.35, z0], [w1, y2, z1], under(y2 - 0.1));
    k.box('concrete', [w0 - 0.3, y2 + 2.7, z0], [w1 + 0.3, y2 + 2.95, z1]);
    if (fine) for (let zz = z0 + 0.2; zz < z1; zz += 0.35) k.box('louver', [w0 - 0.1, y2 + 2.58, zz - 0.03], [w1 + 0.1, y2 + 2.68, zz + 0.03]);
    for (const x of [w0 + 0.12, w1 - 0.12]) {
      // 樓板與屋頂搭到信義樓樓板邊；欄杆和柱退到走廊外
      rail(x, z0 + 0.25, x, z1, y2);
      rail(x, z0 + 0.25, x, z1, y2 + 2.95);
      for (const t of [0.06, 0.35, 0.65, 0.96]) k.part('linkPost', 'white', () => new THREE.CylinderGeometry(0.1, 0.1, 2.7, 10).translate(0, 1.35, 0), x, y2, z0 + (z1 - z0) * t);
      for (const t of [0.08, 0.92]) k.part('linkLeg', 'tan', () => new THREE.BoxGeometry(0.5, y2 - 0.35 - base, 0.5).translate(0, (y2 - 0.35 - base) / 2, 0), x, base, z0 + (z1 - z0) * t);
    }
    k.warp = undefined;
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials), high = top + over;
    k.box('granite', [west, base, -S], [fin, top, S]);
    k.box('granite', [west, top, -S], [block, high, 1.4]);
    k.add('white', prism(drum(r, fin, 10), F, top + 0.45));
    k.add('granite', prism(drum(ring, fin, 10), base, F));
    k.add('concrete', prism(drum(r + 1.4, fin, 10), high, high + 0.42));
    k.box('concrete', [west - 1.6, high, -S - 1.5], [fin, high + 0.42, 1]);
    k.box('granite', [bridge0, F - 0.4, S], [bridge1, F * 2, S + size('bridgeLength')]);
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), farModel = mass();
  lod.addLevel(make(true), 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(farModel, 330, 0.08);
  lod.position.set(d.origin[0], -base, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far: farModel };
}
