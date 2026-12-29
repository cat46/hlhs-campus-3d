import * as THREE from 'three';
import { plinth, type Building, type Point, type ScienceDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';
import { palette, trim } from './trim.ts';
import { signFont, signTexture } from './sign.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.94, vertexColors: true, ...extra });

/** 面的四角依序給定，展開成兩個三角形 */
const quads = (list: THREE.Vector3[][]) => {
  const g = new THREE.BufferGeometry(), p = list.flatMap(([a, b, c, d]) => [a!, b!, c!, a!, c!, d!]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap((v) => [v.x, v.y, v.z]), 3));
  g.computeVertexNormals();
  return g;
};

/**
 * 科學樓（牆上字牌為「科學館」）。區域座標：X 正向為東北（近大門），Z 正向為東南（操場側），負向為民權路側。
 * y=0 是 1 樓地板；操場側地面與 1 樓同高，東北端與路側地面較高，約在 1、2 樓之間。
 * 操場側是六角形窗框，西南段 7 間、東北段 14 間，中間是凹縫與電梯塔；路側東北段是三層樓高的拱形牆。尺寸皆為推估。
 */
export function buildScience(b: Building, d: ScienceDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), bay = size('bay'), face = d.face, rear = face - size('depth'), hall = face - size('corridorWidth');
  const south = d.southWest, east = d.northEast, nx = d.end - east.length * bay, sx1 = nx - size('gapWidth'), sx0 = sx1 - south.length * bay, end = d.end;
  const roof = 4 * F, cap = roof + size('parapetHeight'), base = -1.2, high = size('sunken') - size('plinth');
  const materials = {
    ...palette(b.color), cream: flat('#dbd1c5'), clay: flat('#c9a698'), rust: flat('#bd9486'), pale: flat('#d3ccd0'), rib: flat('#e6e4de'), yellow: flat('#d9ceb6'), bronze: flat('#6b645c', { roughness: 0.6 }),
    rail: flat('#8d7f72', { roughness: 0.5, metalness: 0.25 }), shed: flat('#e6e6df', { roughness: 0.55 }), granite: rainable(flat('#b9b1a6')), slat: flat('#cfd1ce'),
  };
  const bays = [...south.map((kind, i) => ({ kind, x: sx0 + bay * (i + 0.5), i, block: 0 })), ...east.map((kind, i) => ({ kind, x: nx + bay * (i + 0.5), i, block: 1 }))];
  /** 六角框內緣；ground 為 1 樓落地的開口 */
  const w1 = bay * 0.385, w2 = bay * 0.43, sill = F * 0.26, head = F * 0.74, peak = F * 0.91, foot = F * 0.09;
  const ring = (ground: boolean): Point[] => ground
    ? [[-w1, 0], [0, 0], [w1, 0], [w2, F * 0.42], [w1, head], [0, peak], [-w1, head], [-w2, F * 0.42]]
    : [[-w1, sill], [0, foot], [w1, sill], [w2, F / 2], [w1, head], [0, peak], [-w1, head], [-w2, F / 2]];
  const plate = (pts: Point[], thick: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: thick, bevelEnabled: false });
  /** 一格六角框：外緣交點外凸、中點內收，形成照片中的折面 */
  const cell = (ground: boolean) => {
    const h = bay / 2, outer: [number, number, number][] = [[-h, 0, 0.16], [0, 0, 0.02], [h, 0, 0.16], [h, F / 2, 0.02], [h, F, 0.16], [0, F, 0.02], [-h, F, 0.16], [-h, F / 2, 0.02]], inner = ring(ground);
    const v = (p: Point, z: number) => new THREE.Vector3(p[0], p[1], z), list: THREE.Vector3[][] = [];
    outer.forEach((o, i) => {
      const j = (i + 1) % 8, n = outer[j]!, a = inner[i]!, c = inner[j]!;
      if (!(ground && i < 2)) list.push([new THREE.Vector3(...o), new THREE.Vector3(...n), v(c, -0.06), v(a, -0.06)]);
      list.push([v(a, -0.06), v(c, -0.06), v(c, -0.42), v(a, -0.42)]);
    });
    return quads(list);
  };

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, { window, rail, slope } = trim(k, fine, F);
    const dusk = (_x: number, y: number, z: number) => 1 - 0.2 * THREE.MathUtils.clamp((face - 0.4 - z) / (face - hall), 0, 1) - 0.08 * (((y % F) + F) % F) / F;

    // ---- 主體：教室量體、走廊樓板、基座 ----
    for (const [x0, x1] of [[sx0 + 0.3, sx1], [nx, end - 0.25]] as const) {
      k.box('pale', [x0, base, rear + 0.35], [x1, roof, hall], dusk);
      for (let f = 1; f <= 4; f++) k.box('white', [x0, f * F - 0.3, hall], [x1, f * F, face - 0.38], (_x, y) => (y < f * F - 0.1 ? 0.76 : 0.95));
      k.box('granite', [x0, base, hall], [x1, 0, face - 0.02]);
      k.box('cream', [x0 - 0.05, base, face - 0.42], [x1 + 0.05, -0.01, face + 0.02]);
      k.box('concrete', [x0, roof, rear + 0.35], [x1, roof + 0.06, face - 0.3]);
    }

    // ---- 操場側：六角框 ----
    const at = face;
    for (const { kind, x, i, block } of bays) {
      const upper = block === 0 && i >= d.fifth[0] && i <= d.fifth[1], floors = upper ? 5 : 4;
      for (let f = 0; f < floors; f++) {
        const y = f * F, g = f === 0;
        k.part(g ? 'cell0' : 'cell', 'cream', () => cell(g), x, y, at);
        if (kind === 'P') {
          k.part(g ? 'slab0' : 'slab', 'rust', () => plate(ring(g), 0.12), x, y, at - 0.3);
          k.part('gable', 'clay', () => plate([[-w1, head], [w1, head], [0, peak]], 0.18), x, y, at - 0.3);
          continue;
        }
        k.part('gable', 'clay', () => plate([[-w1, head], [w1, head], [0, peak]], 0.18), x, y, at - 0.3);
        if (!g) k.part('apron', 'clay', () => plate([[-w1, sill], [0, foot], [w1, sill]], 0.18), x, y, at - 0.3);
        const door = block === 1 && i === d.door;
        if (door && (f === 1 || f === 2)) { // 坡道與空橋的門：往下開到樓板
          k.box('cream', [x - 1, y, at - 0.35], [x - 0.86, y + 2.2, at + 0.1]);
          k.box('cream', [x + 0.86, y, at - 0.35], [x + 1, y + 2.2, at + 0.1]);
          window(x, y + 0.02, 1.72, 2.2, at + 0.02, 'dark', 0, 4, 4, 'bronze');
          continue;
        }
        const glazed = f > 0 && f < 4 && (kind === 'W' || (block === 1 && i === d.door - 1 && f === 1));
        if (glazed) window(x, y + sill, 2 * w1, head - sill, at - 0.26, f === 1 ? 'dark' : 'glass', 0, f === 1 ? 7 : 5, f === 1 ? 3 : 2, f === 1 ? 'bronze' : 'white');
        else if (f === 4) window(x, y + sill, 2 * w1, head - sill, at - 0.26, 'dark', 0, 14, 2, 'bronze');
        else {
          // 走廊內側的教室門窗
          if (i % 3 === 1) window(x - 1, y + 0.02, 1, 2.1, hall + 0.03, 'dark', 0, 1, 1);
          window(x + (i % 3 === 1 ? 0.7 : 0), y + 0.95, 2, 1.3, hall + 0.03, f === 0 ? 'dark' : i % 2 ? 'curtain' : 'glass', 0, 4, 2);
        }
      }
      // 女兒牆：柱線處到頂，中間是倒三角
      if (upper) continue;
      const rise = block === 0 && i === south.length - 1 ? F * 0.72 : cap - roof;
      k.box('rust', [x - bay / 2, roof, at - 0.3], [x + bay / 2, roof + rise, at - 0.05]);
      if (rise > cap - roof) { k.box('cream', [x + bay / 2 - 0.35, roof, at - 0.3], [x + bay / 2, roof + rise, at + 0.05]); continue; }
      k.part('crown', 'cream', () => plate([[-bay / 2, 0], [bay / 2, 0], [bay / 2, rise], [0, rise * 0.3], [-bay / 2, rise]], 0.12), x, roof, at - 0.06);
      k.box('cream', [x - bay / 2, roof + rise - 0.02, at - 0.34], [x + bay / 2, roof + rise + 0.08, at + 0.08]);
    }

    // ---- 凹縫與電梯塔 ----
    k.box('yellow', [sx1, base, rear + 0.6], [nx, cap - 0.4, face - 1.5], 0.9);
    for (let f = 0; f <= 4; f++) k.box('yellow', [sx1, f * F - (f ? 0.75 : 1.2), face - 1.55], [nx, f < 4 ? f * F + (f ? 0.75 : 0) : cap - 0.3, face - 0.75]);
    for (let f = 0; f < 4; f++) window((sx1 + nx) / 2, f * F + (f ? 0.75 : 0.02), 1.5, f ? F - 1.5 : F - 0.77, face - 1.46, 'dark', 0, 2, 1);
    const [e0, e1] = [nx + 0.7, nx + 3.6], ez = face + size('towerReach'), et = roof + size('towerRise');
    k.box('pale', [e0 + 0.12, base, face - 0.4], [e1 - 0.12, et - 0.1, ez - 0.12]);
    for (const x of [e0, e1 - 0.35]) for (const z of [ez - 0.35, face + 0.05]) k.box('rib', [x, base, z], [x + 0.35, et, z + 0.35]);
    for (let f = 0; f <= 5; f++) { const y = f === 5 ? et - 0.35 : f * F - 0.15 * +(f > 0); k.box('rib', [e0 + 0.02, y, face], [e1 - 0.02, y + 0.35, ez - 0.02]); }
    k.box('rib', [e0 - 0.25, et, face - 0.5], [e1 + 0.25, et + 0.18, ez + 0.25], (_x, y) => (y < et + 0.02 ? 0.8 : 1));

    // ---- 西南端立面：兩塊橘色牆板與走廊端部開口 ----
    const mid = (rear + hall) / 2;
    k.box('cream', [sx0, base, rear], [sx0 + 0.3, F - 0.1, hall]);
    for (let f = 1; f <= 4; f++) {
      const y0 = f * F, y1 = f === 4 ? cap : y0 + F;
      k.box('clay', [sx0 + 0.14, y0, rear + 0.1], [sx0 + 0.4, y1, hall]);
      k.box('cream', [sx0, y0 - 0.1, rear], [sx0 + 0.3, y0 + 0.4, face - 0.1]);
      if (f < 4) for (const z of [rear, mid - 0.18, hall - 0.3]) k.box('cream', [sx0, y0, z], [sx0 + 0.3, y1, z + 0.38]);
      if (f < 4) rail(sx0 + 0.15, hall + 0.1, sx0 + 0.15, face - 0.5, y0 + 0.1);
    }
    k.box('clay', [sx0 + 0.05, roof + 0.4, rear], [sx0 + 0.3, cap, face - 0.05]);
    k.box('cream', [sx0, base, face - 0.45], [sx0 + 0.32, cap, face]);

    // ---- 東北端立面 ----
    k.box('cream', [end - 0.3, base, rear], [end, cap, face - 0.02]);
    for (const f of [2, 3]) window(end + 0.02, f * F + 0.85, 1.3, 1.6, face - 1.6, 'glass', P / 2, 2, 2);
    window(end + 0.02, F + 0.02, 1.9, 2.2, face - 2, 'dark', P / 2, 2, 1, 'bronze');

    // ---- 路側西南段：柱、窗、層層出挑的雨庇 ----
    const back = rear, order = [...south];
    k.box('cream', [sx0 + 0.3, base, back + 0.05], [sx1, F + 0.3, back + 0.36]);
    order.forEach((kind, i) => {
      const x = sx0 + bay * (i + 0.5), w = bay - 0.46, up = i >= d.fifth[0] && i <= d.fifth[1];
      for (let f = 1; f < (up ? 5 : 4); f++) {
        const y = f * F;
        k.box('clay', [x - bay / 2, y, back + 0.12], [x + bay / 2, y + F, back + 0.36], (_x, yy) => (yy > y + F - 0.1 ? 0.8 : 1));
        const blank = kind === 'P' || (f === 4 && i < d.fifth[1]);
        if (blank) for (const h of [0.95, 2.3]) k.box('rust', [x - w / 2, y + h, back - 0.08], [x + w / 2, y + h + 0.1, back + 0.14]);
        else if (f === 1 || f === 4) louvre(x, y + 0.75, w - 0.2, 1.7, back + 0.08, f === 1);
        else for (const [h, t] of [[0.72, 0.78], [1.68, 0.86]] as const) window(x, y + h, w - 0.15, t, back + 0.08, 'glass', P, 5, 2);
        if (!blank && f > 1 && f < 4) k.box('rust', [x - w / 2, y + 1.5, back - 0.1], [x + w / 2, y + 1.68, back + 0.14]);
        const out = f >= 3 ? 1.25 : 0.85;
        k.add('concrete', slope([[-0.05, 0], [out, -0.12], [out, 0], [-0.05, 0.16]], bay - (f >= 3 ? 0 : 0.35)).rotateY(P / 2).translate(x, y + F - 0.1, back + 0.1), (_x, yy) => (yy < y + F - 0.13 ? 0.72 : 1));
      }
      if (!up) k.box(i === south.length - 1 ? 'yellow' : 'rust', [x - bay / 2, roof, back + 0.1], [x + bay / 2, cap, back + 0.36]);
    });
    for (let i = 0; i <= south.length; i++) k.box('cream', [sx0 + bay * i - 0.23, base, back - 0.12], [sx0 + bay * i + 0.23, i > d.fifth[0] - 1 && i < d.fifth[1] + 2 ? roof + F : roof, back + 0.3]);

    // ---- 5 樓與屋頂鐵皮棚 ----
    const u0 = sx0 + bay * d.fifth[0], u1 = sx0 + bay * (d.fifth[1] + 1), ut = roof + F;
    k.box('rib', [u0, roof, back + 0.35], [u0 + 0.25, ut + 0.6, face - 0.1]);
    k.box('rib', [u1 - 0.25, roof, back + 0.35], [u1, ut + 0.6, face - 0.1]);
    k.box('dark', [u0 + 0.3, roof, back + 0.4], [u1 - 0.3, ut - 0.1, face - 0.6]);
    k.box('concrete', [u0, ut - 0.1, back - 0.9], [u1, ut + 0.12, face - 0.2], (_x, y) => (y < ut - 0.05 ? 0.75 : 1));
    k.box('cream', [u0, ut, face - 0.3], [u1, ut + 0.75, face + 0.05]);
    for (let i = d.fifth[0]; i <= d.fifth[1]; i++) k.part('crown5', 'clay', () => plate([[-w1, 0.7], [0, 0.2], [w1, 0.7]], 0.06), sx0 + bay * (i + 0.5), ut, face + 0.03);
    k.box('cream', [u0, ut, back - 0.05], [u1, ut + 0.6, back + 0.35]);
    for (const [x0, x1] of [[sx0 - 0.5, u0 - 0.05], [u1 + 0.05, sx1 + 0.2]] as const) {
      // 向操場側傾斜的單斜屋面，靠細柱撐高
      const y0 = cap + 0.25, y1 = cap + 1.35;
      k.add('shed', slope([[-(face + 0.5), y0], [-(back - 0.5), y1], [-(back - 0.5), y1 + 0.12], [-(face + 0.5), y0 + 0.12]], x1 - x0).rotateY(P / 2).translate((x0 + x1) / 2, 0, 0), (_x, _y, z) => (z > face ? 0.95 : 1));
      if (fine) for (const x of [x0 + 0.8, (x0 + x1) / 2, x1 - 0.5]) for (const [z, y] of [[face - 0.6, y0 + 0.1], [(face + back) / 2, (y0 + y1) / 2], [back + 0.6, y1 - 0.1]] as const) k.box('steel', [x - 0.05, roof, z - 0.05], [x + 0.05, y, z + 0.05]);
    }

    // 東北段長條白色鐵皮屋頂，屋脊上有通風器
    {
      const y0 = cap + 0.12, zs = face + 0.35, ze = rear + 0.1, zm = (zs + ze) / 2;
      k.add('shed', slope([[-zs, y0], [-zm, y0 + 0.75], [-ze, y0], [-ze, y0 + 0.1], [-zm, y0 + 0.85], [-zs, y0 + 0.1]], end - nx - 3.2).rotateY(P / 2).translate((nx + 3.6 + end + 0.4) / 2, 0, 0));
      if (fine) for (let x = nx + 9; x < end - 2; x += 7.5) k.part('vent', 'steel', () => new THREE.CylinderGeometry(0.32, 0.26, 0.6, 12), x, y0 + 1.1, zm);
    }

    // ---- 路側東北段：三層樓高的拱形牆 ----
    const deep = size('archDepth'), step = size('archStep'), r = step * 0.335, front = back - deep, lo = high + 0.35, hi = roof - 0.45;
    const wall = new THREE.Shape([[nx, base], [end, base], [end, cap], [nx, cap]].map(([x, y]) => new THREE.Vector2(x, y)));
    const arches: number[] = [];
    for (let x = end - step / 2; x > nx + r + 0.4; x -= step) arches.push(x);
    for (const x of arches) {
      const h = new THREE.Path();
      h.moveTo(x - r, lo + r);
      h.absarc(x, lo + r, r, P, 2 * P, false);
      h.lineTo(x + r, hi - r);
      h.absarc(x, hi - r, r, 0, P, false);
      h.closePath();
      wall.holes.push(h);
    }
    k.add('cream', new THREE.ExtrudeGeometry(wall, { depth: deep, bevelEnabled: false, curveSegments: fine ? 14 : 7 }).translate(0, 0, front));
    k.box('clay', [nx + 0.1, base, back - 0.03], [end - 0.1, roof, back + 0.37]);
    for (const x of arches) {
      k.box('rust', [x - 0.09, lo, back - 0.16], [x + 0.09, hi - 0.1, back]);
      for (let f = 1; f < 4; f++) for (const s of [-1, 1]) k.part('sideLouvre', 'slat', () => slats(0.95, 1.35), x + s * (r - 0.45), f * F + (f === 3 ? 0.4 : 0.75), back - 0.42, P + s * 0.7);
    }
    function louvre(x: number, y: number, w: number, h: number, z: number, dark: boolean) { k.part(`louvre${w.toFixed(2)}${dark}`, dark ? 'bronze' : 'slat', () => slats(w, h), x, y, z, P); }
    function slats(w: number, h: number) {
      const n = fine ? Math.round(h / 0.15) : 1, list: THREE.BufferGeometry[] = [];
      for (let i = 0; i < n; i++) list.push(fine ? new THREE.BoxGeometry(w, 0.13, 0.03).rotateX(-0.6).translate(0, (h * (i + 0.5)) / n, 0.02) : new THREE.BoxGeometry(w, h, 0.06).translate(0, h / 2, 0));
      if (fine) for (const s of [-1, 1]) list.push(new THREE.BoxGeometry(0.05, h, 0.1).translate((s * w) / 2, h / 2, 0));
      const pos = list.flatMap((g) => [...g.toNonIndexed().getAttribute('position').array]), nor = list.flatMap((g) => [...g.toNonIndexed().getAttribute('normal').array]), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      return g;
    }

    // ---- 2 樓入口平台與折返的無障礙坡道 ----
    const px = nx + bay * (d.door + 0.5), p0 = px - 1.7, p1 = px + 1.5, z0 = face + 0.05, z1 = face + 1.65, z2 = face + 3.2, far = end - 0.6, half = (F + high) / 2;
    k.box('granite', [p0, base, z0], [p1, F, z1]);
    k.add('granite', slope([[p1, base], [far - 1.5, base], [far - 1.5, half], [p1, F]], z1 - z0).translate(0, 0, (z0 + z1) / 2));
    k.box('granite', [far - 1.5, base, z0], [far, half, z2]);
    k.add('granite', slope([[p1 + 0.4, base], [far - 1.5, base], [far - 1.5, half], [p1 + 0.4, high + 0.02]], z2 - z1).translate(0, 0, (z1 + z2) / 2));
    rail(p1, z1, far - 1.5, z1, F, half);
    rail(p1 + 0.4, z2 - 0.06, far - 1.5, z2 - 0.06, high, half);
    rail(far - 1.5, z2 - 0.06, far - 0.06, z2 - 0.06, half);
    rail(far - 0.06, z0, far - 0.06, z2 - 0.06, half);
    const steps = 7;
    for (let i = 1; i < steps; i++) k.box('granite', [p0 - 0.3 * i, base, z0], [p0 - 0.3 * (i - 1), F - ((F - high) * i) / steps, z1]);
    for (const z of [z1 - 0.06]) rail(p0 - 0.3 * (steps - 1), z, p0, z, high, F);

    // ---- 升旗台與旗桿 ----
    const [fx, fz] = d.flag, soil = -size('plinth');
    k.box('granite', [fx - 4, base, fz - 1.6], [fx + 4, soil + 0.6, fz + 1.6]);
    k.box('white', [fx - 0.18, soil + 0.6, fz - 0.18], [fx + 0.18, soil + 1.5, fz + 0.18]);
    k.part('pole', 'white', () => new THREE.CylinderGeometry(0.05, 0.08, 9, 10).translate(0, 4.5, 0), fx, soil + 1.5, fz);
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    k.box('cream', [sx0, base, rear], [sx1, cap, face]);
    k.box('cream', [nx, base, rear - size('archDepth')], [end, cap, face]);
    k.box('yellow', [sx1, base, rear + 0.6], [nx, cap - 0.4, face - 1]);
    k.box('cream', [sx0 + bay * d.fifth[0], cap, rear], [sx0 + bay * (d.fifth[1] + 1), roof + F + 0.7, face]);
    k.box('pale', [nx + 0.7, base, face], [nx + 3.6, roof + size('towerRise'), face + size('towerReach')]);
    for (const { kind, x } of bays) for (let f = 0; f < 4; f++) k.box(kind === 'P' ? 'rust' : 'dark', [x - w1, f * F + (f ? sill : 0), face - 0.1], [x + w1, f * F + head, face + 0.04]);
    return k.build(b.id);
  }

  const near = make(true);
  for (const [t, i] of d.sign) {
    const map = signTexture(128, 128, t, (g) => { g.fillStyle = '#4c5150'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#eceade'; g.font = signFont(100); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 70); });
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.08), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
    m.position.set(nx + bay * (i + 0.5), roof + 0.75, face + 0.16);
    m.castShadow = m.receiveShadow = true;
    near.add(m);
  }
  const lod = new THREE.LOD(), far = mass();
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
