import * as THREE from 'three';
import { plinth, type Building, type Point, type RenaiDetail } from '../data/campus.ts';
import { boxes, Kit, type Hole } from './kit.ts';
import { signFont, signTexture } from './sign.ts';
import { palette, plates, trim } from './trim.ts';

/** 往地下室樓梯的開口，區域座標 x0、x1、z0、z1 */
function stairwell(d: RenaiDetail) {
  const v = (k: string) => d.sizes[k]!.value, half = v('depth') / 2, pc = v('porticoCentre');
  const foot = -half + 0.2 + v('corridorWidth') + 1.4;
  return { x0: pc - v('hallWidth') / 2 + 0.1, x1: pc - 1.1, z0: foot + 0.05, z1: foot + 7.4 };
}

/** 同一個開口在場景中的四角，用來在地面挖空 */
export function wellOutline(b: Building, d: RenaiDetail): Point[] {
  const w = stairwell(d), h = THREE.MathUtils.degToRad(b.heading), m = 0.3;
  return ([[w.x0 - m, w.z0 - m], [w.x1 + m, w.z0 - m], [w.x1 + m, w.z1 + m], [w.x0 - m, w.z1 + m]] as const)
    .map(([x, z]) => [d.origin[0] + x * Math.sin(h) + z * Math.cos(h), d.origin[1] + x * Math.cos(h) - z * Math.sin(h)]);
}

/**
 * 仁愛樓與三條連廊。區域座標：X 沿長向（正向為東北端），Z 負向為中庭側、正向為海側門廊。
 * 高度以 1 樓地板為 0，整棟再依 plinth 抬高。尺寸來自 campus.json，多數為照片推估。
 */
export function buildRenai(b: Building, d: RenaiDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const slab = size('slab'), F = size('clearHeight') + slab, top = 2 * F, base = -size('plinth'), high = size('porticoHeight');
  const half = size('depth') / 2, C = -half, S = half, rail = C + 0.2, line = rail + size('corridorWidth'), sea = S - 0.2 - size('seaCorridorWidth');
  const pc = size('porticoCentre'), pi = size('hallWidth') / 2, po = size('porticoWidth') / 2, short = size('shortBay'), front = S + size('porticoDepth');
  const L = size('endSouthWest'), R = size('endNorthEast'), wing = size('wingLength'), linkW = size('linkWidth'), cw = 0.46;
  const split = (a: number, c: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((c - a) * i) / n);
  // 由門廊往兩端：一個短開間、數個標準開間、端部
  const sw = split(pc - po - short, L + wing, d.baysSouthWest), ne = split(pc + po + short, R - wing, d.baysNorthEast);
  const materials = palette(b.color);

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI;
    const { columnAt, arch, railing, window, slope, eave, solarRoof, solarBed, louver, lowRail, stairWing } = trim(k, fine, F);
    const inside = (_x: number, y: number, z: number) => {
      const deep = Math.max(THREE.MathUtils.clamp((z - rail) / (line - rail), 0, 1) * Number(z <= line), THREE.MathUtils.clamp((S - z) / (S - sea), 0, 1) * Number(z >= sea));
      return 1 - 0.13 * deep - 0.1 * deep * ((((y % F) + F) % F) / F);
    };
    const hall = [pc - pi, pc + pi] as const, gate = 1.1, foot = line + 1.4, head = foot + 6.6;

    // 樓板與天花；中央樓梯上方挑空
    const w = stairwell(d);
    for (const [x0, x1, z0, z1] of [[L, w.x0, C, S], [w.x1, R, C, S], [w.x0, w.x1, C, w.z0], [w.x0, w.x1, w.z1, S]] as const) k.box('terrazzo', [x0, base, z0], [x1, 0, z1], inside);
    // 往地下室的樓梯：在西南側主樓梯下方，由海側往中庭側下行
    const deep = size('basementDepth'), down = Math.round(deep / 0.15), gloom = (_x: number, y: number) => 1 - 0.4 * THREE.MathUtils.clamp(-y / deep, 0, 1);
    for (let i = 1; i <= down; i++) k.box('terrazzo', [w.x0, (-deep * i) / down - 0.3, w.z1 - 0.3 * (i - 1)], [w.x1, (-deep * i) / down, w.z1 - 0.3 * i], gloom);
    k.box('terrazzo', [w.x0, -deep - 0.2, w.z0], [w.x1, -deep, w.z1 - 0.3 * down], 0.62);
    for (const [x0, x1, z0, z1] of [[w.x0 - 0.2, w.x0, w.z0 - 0.2, w.z1 + 0.2], [w.x1, w.x1 + 0.2, w.z0 - 0.2, w.z1 + 0.2], [w.x0, w.x1, w.z0 - 0.2, w.z0], [w.x0, w.x1, w.z1, w.z1 + 0.2]] as const) k.box('white', [x0, -deep, z0], [x1, base, z1], gloom);
    const floor2 = (x0: number, x1: number, z0: number, z1: number, y = F) => k.box('white', [x0, y - slab, z0], [x1, y, z1], (x, yy, z) => (yy < y - 0.1 ? inside(x, F - 0.05, z) : 0.97));
    floor2(L, hall[0], rail, S - 0.05);
    floor2(hall[1], R, rail, S - 0.05);
    floor2(hall[0], hall[1], rail, foot);
    floor2(hall[0], hall[1], sea, S - 0.05);
    floor2(pc - gate, pc + gate, foot, head - 0.6);
    // 樓梯頂端平台比中央走道低兩階
    const drop = 0.3;
    floor2(hall[0], hall[1], head, sea, F - drop);
    k.box('terrazzo', [pc - gate, F - drop - 0.2, head - 0.6], [pc + gate, F - drop / 2, head]);
    for (const [x0, x1] of [[L, hall[0]], [hall[1], R]] as const) k.box('white', [x0, top - 0.02, C], [x1, top + 0.1, S], (x, _y, z) => inside(x, top - 0.05, z));
    // 走到底的兩座主樓梯，左右對稱
    const rise = (F - drop) / 22;
    for (const s of [-1, 1]) {
      const [a, c] = [pc + s * (gate + 0.08), pc + s * (pi - 0.1)].sort((p, q) => p - q) as [number, number];
      for (let i = 0; i < 22; i++) k.box('terrazzo', [a, rise * (i + 1) - (i ? 0.3 : rise), foot + 0.3 * i], [c, rise * (i + 1), foot + 0.3 * (i + 1)], 0.9);
      k.add('white', slope([[-foot, 0], [-foot - 0.9, 0], [-head, F - drop - 0.45], [-head, F - drop - 0.2]], c - a).rotateY(P / 2).translate((a + c) / 2, 0, 0), 0.86);
      k.sideWall('steel', foot, head - 0.6, F + 0.9, F + 0.98, pc + s * gate, 0.06);
      if (fine) for (let z = foot; z < head - 0.6; z += 0.15) k.part('bridgeBar', 'steel', () => new THREE.BoxGeometry(0.035, 0.9, 0.035).translate(0, 0.45, 0), pc + s * gate, F, z);
    }

    // 樓梯開口旁的欄杆：直桿到主樓梯底，扶手為暗紅色
    k.sideWall('handrail', foot + 3.1, w.z1, 0.92, 1, w.x1 + 0.05, 0.08);
    for (let z = foot + 3.1; z <= w.z1; z += 0.16) k.part('wellBar', 'steel', () => new THREE.BoxGeometry(0.035, 0.92, 0.035).translate(0, 0.46, 0), w.x1 + 0.05, 0, z);
    for (let z = foot + 1.1; z < foot + 3.1; z += 0.16) { const y = ((z - foot - 0.9) * (F - drop - 0.45)) / 5.7; k.box('steel', [w.x1 + 0.033, 0, z - 0.017], [w.x1 + 0.067, y, z + 0.017]); }
    k.add('handrail', slope([[-w.z1, 0.85], [-w.z1 + 0.3 * down, 0.85 - deep], [-w.z1 + 0.3 * down, 0.78 - deep], [-w.z1, 0.78]], 0.06).rotateY(P / 2).translate(w.x1 - 0.12, 0, 0), 0.9);
    // 主樓梯靠走道側的藍色直桿圍欄，由踏階頂到樓板底
    if (fine) for (const s of [-1, 1]) for (let i = 0; i < 20; i++) k.box('bars', [pc + s * gate - 0.02, rise * (i + 1), foot + 0.3 * i + 0.13], [pc + s * gate + 0.02, F - slab, foot + 0.3 * i + 0.17]);

    // 主屋簷，以及中央貫穿前後的高屋頂
    eave(L - 1.1, pc - pi - 0.2, C - 1.1, S + 1.1, top, 'tan');
    eave(pc + pi + 0.2, R + 1.1, C - 1.1, S + 1.1, top, 'tan');
    k.box('white', [pc - po - 1.5, high - 0.01, C - 1.3], [pc + po + 1.5, high + 0.1, front + 1.5], 0.86);
    k.box('tan', [pc - po - 1.6, high, C - 1.4], [pc + po + 1.6, high + 0.7, front + 1.6]);
    k.box('accent', [pc - po - 1.62, high + 0.7, C - 1.42], [pc + po + 1.62, high + 0.8, front + 1.62]);
    k.box('roof', [pc - po - 1.3, high + 0.75, C - 1.1], [pc + po + 1.3, high + 0.84, front + 1.3]);

    // 柱列
    const outer = [...sw, ...ne];
    for (const x of outer) { columnAt(x, C, top, cw, base); columnAt(x, S, top, cw, base); }
    const offs = [-po, -pi, pi, po];
    for (const o of offs) { columnAt(pc + o, C, high, cw, base); columnAt(pc + o, S, high, cw, base); columnAt(pc + o, front, high, 0.6, base); }
    for (const z of [C, S, front]) for (const [a, c] of [[-po, -pi], [-pi, pi], [pi, po]] as const) arch(pc + a, pc + c, high, z, a === -pi ? 1.15 : 0.85, z === front ? 0.6 : cw);
    for (const z of [C, S]) for (const s of [-1, 1]) k.box('tan', [pc + s * pi, top - 0.35, z - 0.12], [pc + s * po, top + 0.1, z + 0.12]);

    // 中庭側：欄杆、實牆欄板與台階
    const court = (x0: number, x1: number, kind: 'open' | 'solid' | 'steps', y1 = top) => {
      const a = x0 + cw / 2, c = x1 - cw / 2;
      k.wall('tan', a, c, F - 0.45, F + (kind === 'solid' ? 1.05 : 0.08), C, 0.18);
      if (kind !== 'solid') railing(a, c, F + 0.06, C);
      if (kind === 'solid') k.wall('tan', a, c, base, 0.95, C, 0.18);
      else if (kind === 'open') lowRail(a, c, C, base);
      else for (let i = 0; i < 4; i++) k.box('concrete', [a, base, C - 0.32 * (i + 1)], [c, -(i * -base) / 4.6, C + 0.1]);
      if (y1 === top) arch(x0, x1, top, C, x1 - x0 < 3 ? 0.6 : 0.85);
    };
    court(sw[0]!, pc - po, 'open');
    court(pc - po, pc - pi, 'open', high);
    court(pc + pi, pc + po, 'open', high);
    court(pc + po, ne[0]!, 'open');
    const kinds = ['open', 'solid', 'steps', 'open', 'open', 'open'] as const;
    for (const row of [sw, ne]) row.slice(1).forEach((x, i) => court(Math.min(x, row[i]!), Math.max(x, row[i]!), kinds[i]!));
    if (fine) for (const x of outer) for (const y of [F - slab, top]) k.box('white', [x - 0.14, y - 0.42, rail - 0.2], [x + 0.14, y, line], 0.92);

    // 海側：百葉窗走道，間隔有整面實牆
    const seaBay = (x0: number, x1: number, blank: boolean, y1 = top) => {
      const a = x0 + cw / 2, c = x1 - cw / 2;
      if (blank) {
        k.wall('white', a, c, 0.55, top, S, 0.2);
        k.wall('tan', a, c, base, 0.55, S, 0.24);
        if (fine) for (const y of [F * 0.75, F * 1.4]) k.box('concrete', [a, y - 0.02, S + 0.09], [c, y + 0.02, S + 0.12]);
      } else {
        k.wall('tan', a, c, F - 0.4, F + 0.08, S, 0.18);
        railing(a, c, F + 0.06, S);
        lowRail(a, c, S, base);
      }
      if (y1 === top) arch(x0, x1, top, S, x1 - x0 < 3 ? 0.6 : 0.85);
    };
    seaBay(sw[0]!, pc - po, false);
    seaBay(pc - po, pc - pi, false, high);
    seaBay(pc + pi, pc + po, false, high);
    seaBay(pc + po, ne[0]!, false);
    for (const row of [sw, ne]) row.slice(1).forEach((x, i) => seaBay(Math.min(x, row[i]!), Math.max(x, row[i]!), i === 0));
    const ends = [L + 0.25, L + 3.2, sw.at(-1)!, ne.at(-1)!, R - 5.7, R - 3.7, R - 0.25];
    for (const x of [ends[0]!, ends[1]!, ends[4]!, ends[5]!, ends[6]!]) { columnAt(x, S, top, cw, base); }
    seaBay(ends[0]!, ends[1]!, false);
    seaBay(ends[1]!, ends[2]!, true);
    seaBay(ends[3]!, ends[4]!, false);
    seaBay(ends[4]!, ends[5]!, false);
    seaBay(ends[5]!, ends[6]!, true);
    columnAt(L + 0.25, C, top, cw, base);
    columnAt(R - 0.25, C, top, cw, base);

    // 門廊台階與 2 樓欄杆
    for (let i = 0; i < 5; i++) k.box('concrete', [pc - pi + 0.3, base, S], [pc + pi - 0.3, (base * i) / 5, S + 0.4 + 0.36 * (i + 1)]);
    k.wall('tan', pc - pi + 0.23, pc + pi - 0.23, F - 0.4, F + 0.08, S, 0.18);
    railing(pc - pi + 0.23, pc + pi - 0.23, F + 0.06, S);
    k.box('terrazzo', [pc - pi, 0, S - 0.1], [pc + pi, 0.02, S + 0.4]);

    // 教室牆
    const bays = [...[...sw].reverse(), pc - po, pc - pi].slice(0, -1).map((x, i, all) => [x, all[i + 1] ?? pc - pi] as const);
    const rest = [pc + pi, pc + po, ...ne];
    const rooms: (readonly [number, number])[] = [[L + 0.3, L + wing / 2], [L + wing / 2, L + wing], ...bays, ...rest.slice(1).map((x, i) => [rest[i]!, x] as const), [R - wing, R - wing / 2], [R - wing / 2, R - 0.3]];
    for (const y of [0, F]) {
      const inner: Hole[] = [], outerHoles: Hole[] = [];
      rooms.forEach(([x0, x1], i) => {
        const c = (x0 + x1) / 2, w = x1 - x0;
        if (w > 3.5) {
          inner.push({ x: c - 1.75, y: y + 0.9, w: 2.1, h: 1.75 }, { x: c + 0.75, y: y + 0.02, w: 0.95, h: 2.6 });
          window(c - 0.7, y + 0.9, 2.1, 1.75, line + 0.02, 'glass', 0, 4, 3);
          k.part('door', 'steel', () => new THREE.BoxGeometry(0.95, 2.6, 0.06), c + 1.225, y + 1.32, line + 0.04);
          for (const o of [-1.15, 1.15]) { outerHoles.push({ x: c + o - 0.6, y: y + 0.85, w: 1.2, h: 1.75 }); louver(c + o, y + 0.85, 1.2, 1.75, sea); }
        } else {
          outerHoles.push({ x: c - 0.45, y: y + 0.02, w: 0.9, h: 2.5 });
          window(c, y + 0.02, 0.9, 2.5, sea, 'curtain', 0, 1, 2);
        }
        k.box('tan', [x0 - 0.25, y, line - 0.26], [x0 + 0.25, y + F - slab, line], inside);
        if (i === rooms.length - 1) return;
      });
      const gap: Hole = { x: hall[0] + 0.15, y: y + 0.02, w: 2 * pi - 0.3, h: 2.5 };
      k.wall('tan', L, R, y, y + F - (y ? 0 : slab), line, 0.22, [...inner, gap], inside);
      const upper: Hole[] = [{ x: pc - 0.7, y: y + 0.02, w: 1.4, h: 2.5 }, ...[-2.15, 2.15].map((o) => ({ x: pc + o - 0.65, y: y + 0.55, w: 1.3, h: 1.95 }))];
      if (y) for (const o of [-2.15, 2.15]) window(pc + o, y + 0.55, 1.3, 1.95, sea, 'glass', 0, 3, 2);
      k.wall('tan', L, R, y, y + F, sea, 0.22, [...outerHoles, ...(y ? upper : [gap])], inside);
    }
    // 穿堂兩側牆與高處正面牆
    for (const x of hall) {
      k.box('tan', [x - 0.1, 0, line], [x + 0.1, top, sea], 0.85);
      k.box('white', [x - 0.1, top, C + 0.3], [x + 0.1, high, S - 0.3], 0.92);
    }
    k.box('tan', [hall[0] + 0.2, top - 0.35, S - 0.12], [hall[1] - 0.2, high, S + 0.1]);
    k.box('tan', [hall[0] + 0.2, top - 0.35, C - 0.1], [hall[1] - 0.2, top + 1.15, C + 0.12]);

    // 東北端：米色磚牆、橫長窗與水泥花磚；西南端：無窗牆與水平勾縫
    const along = sea - line, holes: (Hole & { screen: boolean; frame: number })[] = d.endWall.map(([f0, f1, y0, y1, screen]) => ({ x: sea - along * f1, y: y0, w: along * (f1 - f0), h: y1 - y0, screen: screen === 1, frame: 0.16 }));
    k.sideWall('tan', line, sea, base, top, R - 0.12, 0.24, holes);
    for (const h of holes) {
      const z = h.x + h.w / 2, y = h.y + h.h / 2, w = +h.w.toFixed(2), t = +h.h.toFixed(2);
      k.box('dark', [R - 0.2, h.y, h.x], [R - 0.16, h.y + h.h, h.x + h.w], 0.7);
      k.part(`trimEnd${w}x${t}`, 'white', () => boxes([[0, t / 2 + 0.08, 0, w + 0.32, 0.16, 0.1], [0, -t / 2 - 0.08, 0, w + 0.32, 0.16, 0.1], [w / 2 + 0.08, 0, 0, 0.16, t, 0.1], [-w / 2 - 0.08, 0, 0, 0.16, t, 0.1]]), R + 0.02, y, z, P / 2);
      if (h.screen) k.part(`screen${w}x${t}`, 'block', () => {
        const nx = Math.round(w / 0.2), ny = Math.round(t / 0.2);
        if (!fine) return new THREE.BoxGeometry(w, t, 0.1);
        return boxes([...Array.from({ length: nx + 1 }, (_, i): [number, number, number, number, number, number] => [-w / 2 + (w * i) / nx, 0, 0, 0.09, t, 0.12]), ...Array.from({ length: ny + 1 }, (_, i): [number, number, number, number, number, number] => [0, -t / 2 + (t * i) / ny, 0, w, 0.09, 0.12])]);
      }, R - 0.08, y, z, P / 2);
    }
    k.sideWall('white', line, sea, base, top, L + 0.12, 0.24);
    if (fine) for (let i = 1; i < 6; i++) k.box('concrete', [L - 0.02, (top * i) / 6 - 0.02, line], [L + 0.02, (top * i) / 6 + 0.02, sea]);
    for (const x of [L + 0.05, R - 0.05]) for (const z of [line, sea]) k.box('white', [x - 0.16, base, z - 0.2], [x + 0.16, top, z + 0.2]);

    // 端部樓梯間；最外側留給連廊
    const out = rail - size('sideLandingWidth') - 0.35;
    for (const [s, end] of [[-1, -L], [1, R]] as const) stairWing(s, end, linkW + 0.1, wing, rail, out, size('sideStairWidth'), size('sideLandingDepth'), top, slab, base, true);

    solarRoof(L + 1.5, pc - po - 2.5, 0, top);
    solarRoof(pc + po + 2.5, R - 1.5, 0, top);
    for (const [z0, z1, y0, y1] of [[C + 1.5, 2.6, 1.3, 1.75], [2.7, front - 0.6, 1.75, 1.2]] as const) solarBed(pc - po, pc + po, z0, z1, high + y0, high + y1, high + 0.8);

    // ---- 三條連廊：由忠孝樓後牆接到本棟，地坪隨兩棟高差緩緩下降 ----
    const level = plinth(b), from = d.linkStart, deck = F - 0.35;
    const link = (x0: number, x1: number, to: number, roof: 'pergola' | 'deck', n: number) => {
      const zs = split(from, to, n);
      k.warp = new THREE.Matrix4().makeTranslation(0, 0, to).multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, level / (to - from), 0, 0, 0, 1, 0, 0, 0, 0, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -to));
      k.box('terrazzo', [x0, -0.5, from], [x1, 0, to]);
      k.box('white', [x0, deck, from], [x1, F, to], (_x, y) => (y < F - 0.1 ? 0.8 : 1));
      k.box('terrazzo', [x0 + 0.1, F, from], [x1 - 0.1, F + 0.02, to]);
      for (const x of [x0, x1]) {
        k.sideWall('tan', from, to, F - 0.5, F + 0.08, x, 0.14);
        zs.forEach((z, i) => {
          if (i && i < n) k.part(`link${roof}`, 'white', () => new THREE.BoxGeometry(0.42, F + (roof === 'pergola' ? 2 : 0.7), 0.42).translate(0, (F + (roof === 'pergola' ? 2 : 0.7)) / 2 - 1, 0), x, 0, z);
          const next = zs[i + 1];
          if (next === undefined) return;
          // 欄杆沿 Z 方向
          const a = z + (i ? 0.22 : 0), c = next - (i < n - 1 ? 0.22 : 0), m = Math.round((c - a) / 0.15);
          k.sideWall('steel', a, c, F + 0.98, F + 1.04, x, 0.07);
          if (fine) for (let j = 1; j < m; j++) k.part('linkBar', 'steel', () => new THREE.BoxGeometry(0.035, 0.94, 0.035).translate(0, 0.52, 0), x, F, a + ((c - a) * j) / m);
          // 1 樓矮牆，下緣圓弧開口；第二段留出入口
          if (i === 1) return;
          const w = (c - a) / 2;
          k.sideWall('tan', a, c, -0.3, 0.86, x, 0.16, fine ? [0, 1].map((j) => ({ x: a + w * j + 0.2, y: 0.2, w: w - 0.4, h: 0.4, round: 0.32 })) : []);
        });
      }
      const y = F + 2.65;
      if (roof === 'pergola') {
        for (const x of [x0 + 0.35, x1 - 0.35]) zs.slice(0, -1).forEach((z) => k.part('lattice', 'white', () => boxes([[-0.13, 1.3, 0, 0.05, 2.6, 0.05], [0.13, 1.3, 0, 0.05, 2.6, 0.05], ...Array.from({ length: 7 }, (_, i): [number, number, number, number, number, number] => [0, 0.3 + i * 0.36, 0, 0.26, 0.04, 0.04])]), x, F, z + 0.5));
        k.box('pane', [x0 - 0.25, y + 0.1, from], [x1 + 0.25, y + 0.12, to]);
        const rows = Math.max(3, Math.round((x1 - x0) / 0.9)), cols = Math.round((to - from) / 0.9);
        for (let i = 0; i <= rows; i++) { const x = x0 - 0.25 + ((x1 - x0 + 0.5) * i) / rows; k.box('beam', [x - 0.04, y, from], [x + 0.04, y + 0.12, to]); }
        if (fine) for (let i = 0; i <= cols; i++) k.part(`purlin${(x1 - x0).toFixed(1)}`, 'beam', () => new THREE.BoxGeometry(x1 - x0 + 0.7, 0.07, 0.07), (x0 + x1) / 2, y + 0.16, from + ((to - from) * i) / cols);
      } else {
        // 東北側連廊：格柵天花，上方是可走的平台
        for (const x of [x0 + 0.12, x1 - 0.12]) zs.forEach((z, i) => { if (i < n) k.part('round', 'white', () => new THREE.CylinderGeometry(0.09, 0.09, 2.65, 10).translate(0, 1.325, 0), x, F, z + 0.3); });
        k.box('concrete', [x0 - 0.3, y + 0.1, from], [x1 + 0.3, y + 0.3, to]);
        if (fine) for (let i = 0; i < (to - from) / 0.35; i++) k.part('slat', 'louver', () => new THREE.BoxGeometry(x1 - x0 + 0.3, 0.1, 0.06), (x0 + x1) / 2, y + 0.04, from + 0.2 + i * 0.35);
        for (const x of [x0 - 0.2, x1 + 0.2]) {
          k.sideWall('steel', from, to, y + 1.2, y + 1.27, x, 0.06);
          zs.forEach((z) => k.part('topPost', 'stone', () => new THREE.BoxGeometry(0.28, 1.1, 0.28).translate(0, 0.55, 0), x, y + 0.3, z));
          if (fine) for (let z = from + 0.15; z < to; z += 0.18) k.part('topBar', 'steel', () => new THREE.BoxGeometry(0.03, 0.9, 0.03).translate(0, 0.45, 0), x, y + 0.3, z);
        }
      }
      k.warp = undefined;
    };
    link(pc - pi - 0.1, pc + pi + 0.1, C - 0.1, 'pergola', 4);
    link(L, L + linkW, out - 0.1, 'pergola', 3);
    link(R - linkW, R, out - 0.1, 'deck', 4);
    // 中央連廊西南側的無障礙坡道
    k.add('stone', slope([[-(C - 1), base], [-from - 2.6, base], [-(C - 3.6), 0], [-(C - 1), 0]], 1.5).rotateY(P / 2).translate(pc - pi - 0.95, 0, 0));
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    k.box('white', [L, base, C], [R, top, S]);
    k.box('tan', [L - 1.1, top, C - 1.1], [R + 1.1, top + 0.52, S + 1.1]);
    k.box('accent', [L - 1.12, top + 0.52, C - 1.12], [R + 1.12, top + 0.62, S + 1.12]);
    k.box('tan', [pc - po - 1.6, high, C - 1.4], [pc + po + 1.6, high + 0.8, front + 1.6]);
    for (const [a, c] of [[pc - pi, pc + pi], [L, L + linkW], [R - linkW, R]] as const) k.box('concrete', [a, F - 0.9, d.linkStart], [c, F - 0.4, C]);
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = mass(), near = make(true);
  near.add(plates('仁愛樓', pc, top + 0.42, C - 0.12, 0.62), schoolName(pc, top + 0.75, S + 0.12));
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}

/** 海側門廊的校名，依實景由右至左書寫 */
function schoolName(x: number, y: number, z: number) {
  const map = signTexture(1024, 400, '國立花蓮高中', (g) => {
    g.fillStyle = '#dccbb0';
    g.fillRect(0, 0, 1024, 400);
    g.fillStyle = '#2f2c2a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = signFont(110);
    [...'立國'].forEach((t, i) => g.fillText(t, 330 + i * 364, 100));
    g.font = signFont(150);
    [...'中高蓮花'].forEach((t, i) => g.fillText(t, 215 + i * 198, 280));
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.6), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}
