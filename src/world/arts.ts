import * as THREE from 'three';
import { plinth, type ArtsDetail, type Building, type Point } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit, type Hole } from './kit.ts';
import { prism } from './shapes.ts';
import { signFont, signTexture } from './sign.ts';
import { palette, trim } from './trim.ts';

const flat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.94, vertexColors: true, ...extra });

/**
 * 藝能大樓。區域座標：X 正向為東北（體育館側），負向為西南（籃球場側）；Z 負向為正面（操場側）。y=0 是 1 樓地板。
 * 正面左右對稱：兩翼有橫條窗，兩座圓塔凸出，中段退縮，下方是兩層樓高的門廊，上方是格框走廊。
 * 兩側端牆為凸柱與深窗。背面依空拍圖：籃球場側翼棟較突出，中段退縮，有弧形窗台、拱形開口與樓梯塔。尺寸皆為照片與地圖推估。
 */
export function buildArts(b: Building, d: ArtsDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), up = size('plinth'), base = -up - 0.5, H = size('length') / 2, front = -size('depth') / 2, rear = -front;
  const r = size('drumRadius'), wing = H - size('wingWidth'), mid = wing - 2 * r, cx = wing - r, face = front + size('recess'), hall = face + size('arcadeDepth'), nose = front - size('towerReach') + r;
  const roof = 4 * F, cap = roof + size('parapetHeight'), peak = cap + size('towerRise'), back = rear - size('backRecess') - 1.5, beam = 2 * F - 2.15;
  const materials = {
    ...palette(b.color), pink: flat('#cebcb8'), olive: flat('#cac3b6'), tile: flat('#e2e2de'), cream: flat('#ebe6d3'), red: flat('#b3716a', { roughness: 0.6 }), rail: flat('#8d857c', { roughness: 0.5, metalness: 0.25 }),
    leaf: flat('#a9b89c'), granite: rainable(flat('#c5b1ac')), plate: flat('#4c5150'), shed: flat('#8fa396', { roughness: 0.55 }),
  };
  /** 兩翼的背面位置不同：籃球場側往海側突出，體育館側較淺 */
  const rearAt = (s: number) => (s < 0 ? rear + size('wingBack') : rear - size('wingShort'));
  /** 牆面顏色逐層交替；0 為 1 樓 */
  const tone = (f: number) => (f % 2 ? 'olive' : 'pink');
  const lights = Array.from({ length: 5 }, (_, i): [number, number] => [i * F + 0.04, i * F + 1.46]);

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI, n = fine ? 28 : 12, { window, rail, slope, solarBed } = trim(k, fine, F);
    const under = (y0: number) => (_x: number, y: number) => (y < y0 ? 0.76 : 1);
    /** 牆面依樓層換色 */
    const bands = (y0: number, y1: number, put: (mat: string, a: number, c: number) => void) => {
      for (let f = 0; f < 5; f++) { const a = Math.max(y0, f ? f * F : -99), c = Math.min(y1, f < 4 ? (f + 1) * F : 99); if (c > a) put(tone(f), a, c); }
    };

    for (const s of [1, -1]) {
      const span = (a: number, c: number): [number, number] => [Math.min(s * a, s * c), Math.max(s * a, s * c)], inner = H - 0.9, rear = rearAt(s);
      // ---- 兩翼：正面橫條窗 ----
      k.box('tile', [span(mid + 0.05, inner)[0], base, front + 0.6], [span(mid + 0.05, inner)[1], roof, rear], 0.96);
      const [w0, w1] = span(wing, H), pitch = (size('wingWidth') - 1.1) / 6;
      bands(base, cap, (m, a, c) => {
        const f = Math.round(c / F) - 1, holes: Hole[] = c <= roof + 0.01 ? Array.from({ length: 6 }, (_, i) => { const x = s * (wing + 0.2 + pitch * (i + 0.5)); return { x: x - (pitch - 0.2) / 2, y: (f + 1) * F - 0.85, w: pitch - 0.2, h: 0.52 }; }) : [];
        k.wall(m, w0, w1, a, c, front + 0.2, 0.4, holes);
        for (const h of holes) window(h.x + h.w / 2, h.y, h.w, h.h, front + 0.36, 'glass', 0, 2, 1);
      });
      k.box('granite', [span(wing, H + 0.12)[0], base, front - 0.45], [span(wing, H + 0.12)[1], -up + 0.22, front + 0.05]);

      // ---- 端牆：凸柱、遮陽板與上下兩排窗 ----
      const z0 = front + 0.4, bay = (rear - z0) / d.endBays, [c0, c1] = span(inner, H), [a0, a1] = span(inner, H - 0.12);
      for (let i = 1; i <= d.endBays; i++) { const z = Math.min(z0 + bay * i, rear - 0.25); k.box('tile', [c0, base, z - 0.25], [c1, roof, z + 0.25]); }
      k.box('tile', [c0, roof - 0.45, z0], [c1, cap, rear], under(roof - 0.4));
      for (let f = 0; f < 4; f++) {
        const y = f * F;
        k.box('tile', [a0, f ? y - 0.45 : base, z0], [a1, y + 0.95, rear - 0.1], f ? (_x, yy) => (yy < y ? 0.74 : 0.95) : 0.95);
        k.box('tile', [a0, y + 1.98, z0], [span(inner, H - 0.03)[1] * +(s > 0) + a1 * +(s < 0), y + 2.07, rear - 0.1], under(y + 2));
        for (let i = 0; i < d.endBays; i++) {
          const z = z0 + bay * (i + 0.5);
          window(s * (inner + 0.08), y + 0.97, bay - 0.55, 1, z, i % 3 ? 'glass' : 'curtain', P / 2, 4, 1);
          window(s * (inner + 0.08), y + 2.09, bay - 0.55, 0.88, z, 'dark', P / 2, 4, 1);
        }
      }
      if (s < 0) k.add('shed', slope([[-H - 1.7, 1.75], [-H, 2.1], [-H, 2.18], [-H - 1.7, 1.83]], rear - z0 - 0.4).translate(0, 0, (z0 + rear) / 2));

      // ---- 圓塔：平直側牆接半圓，每層半樓處一圈窗 ----
      const half = (rad: number, z: number, c = n): Point[] => Array.from({ length: c + 1 }, (_, i): Point => { const a = P - (P * i) / c; return [s * cx + rad * Math.cos(a), -z + rad * Math.sin(a)]; });
      bands(base, peak, (m, a, c) => k.box(m, [span(mid, wing)[0], a, nose], [span(mid, wing)[1], c, a >= roof ? face + 2.4 : face + 0.5]));
      [[base, lights[0]![0]], ...lights.map(([, y], i) => [y, lights[i + 1]?.[0] ?? peak])].forEach(([y0, y1], i) => k.add(['pink', 'pink', 'olive', 'pink', 'olive', 'pink'][i]!, prism(half(r, nose), y0!, y1!), under(i ? y0! + 0.01 : -99)));
      k.add('granite', prism(half(r + 0.22, nose), base, -up + 0.22));
      for (const [y0, y1] of lights) {
        k.add('curtain', prism(half(r - 0.14, nose), y0, y1), (_x, y) => (y > y1 - 0.05 ? 0.84 : 1));
        if (!fine) continue;
        for (const y of [y0, y0 + 0.45, y0 + 0.9, y1 - 0.07]) k.add('cream', prism(half(r - 0.05, nose), y, y + 0.07));
        for (let i = 0; i <= 9; i++) { const a = P * (0.03 + (0.94 * i) / 9); k.part('mullion', 'cream', () => new THREE.BoxGeometry(0.12, 1.42, 0.07).translate(0, 0.71, 0), s * cx + (r - 0.07) * Math.cos(a), y0, nose - (r - 0.07) * Math.sin(a), a); }
      }
      // 塔頂棚架：前高後低
      const lid: Point[] = [[span(mid - 0.3, wing + 0.3)[0], -(face + 2.7)], ...half(r + 0.3, nose), [span(mid - 0.3, wing + 0.3)[1], -(face + 2.7)]], tilt = (g: THREE.BufferGeometry) => g.translate(0, 0, -nose).rotateX(0.085).translate(0, peak + 0.42, nose);
      k.add('red', tilt(prism(lid, 0, 0.12)));
      k.add('beam', tilt(prism(lid, -0.1, -0.005)));
      if (fine) for (const [x, z] of [[mid + 0.4, nose], [wing - 0.4, nose], [cx, nose - r + 0.4], [mid + 0.4, face + 1.5], [wing - 0.4, face + 1.5]] as const) k.box('beam', [s * x - 0.05, peak - 0.05, z - 0.05], [s * x + 0.05, peak + 0.4 - (z - nose) * 0.085, z + 0.05]);

      // ---- 兩翼的紅色鐵皮屋頂；籃球場側中段沒有屋頂 ----
      const rx = s * (wing + H) / 2, half2 = (H - wing) / 2 + 0.5, pieces = s > 0 ? [[front - 0.5, rear + 0.5]] : [[front - 0.5, front + 3.6], [front + 11.6, rear + 0.5]];
      for (const [p, q] of pieces as [number, number][]) {
        const gable = (y: number, t: number) => slope([[-half2, y], [0, y + 0.6], [half2, y], [half2, y + t], [0, y + 0.6 + t], [-half2, y + t]], q - p).translate(rx, 0, (p + q) / 2);
        k.add('red', gable(cap + 0.16, 0.12));
        k.add('beam', gable(cap + 0.05, 0.105));
      }
      k.box('concrete', [span(wing, H)[0], roof, front + 0.4], [span(wing, H - 0.9)[1] * +(s > 0) + span(wing, H)[1] * +(s < 0), roof + 0.06, rear]);
      k.box('tile', [span(wing, H)[0], roof - 0.05, rear - 0.3], [span(wing, H)[1], cap, rear]);
      bands(roof, cap, (m, a, c) => k.box(m, [span(wing - 0.01, wing + 0.3)[0], a, front], [span(wing - 0.01, wing + 0.3)[1], c, rear]));
      if (s < 0) solarBed(-H + 0.4, -wing + 0.6, front + 4.4, rear - 0.6, cap + 1.7, cap + 1.05, roof);
      if (s > 0) for (let j = 0; j < 2; j++) for (let i = 0; i < (fine ? 10 : 1); i++) {
        const w = fine ? 1.66 : 17.5, z = fine ? front + 3.5 + i * 1.75 : front + 11.4;
        k.part(`solar${fine}`, 'solar', () => new THREE.BoxGeometry(3.6, 0.06, w).rotateZ(-0.1), rx - 2 + j * 3.8, cap + 1.45 - j * 0.38, z);
        if (fine && i % 3 === 0) k.box('steel', [rx - 2 + j * 3.8 - 0.05, cap + 0.5, z - 0.05], [rx - 2 + j * 3.8 + 0.05, cap + 1.4 - j * 0.38, z + 0.05]);
      }

      // ---- 門廊兩側牆墩、坡道 ----
      const [p0, p1] = span(7.35, mid);
      bands(base, beam, (m, a, c) => k.box(m, [p0, a, face], [p1, c, hall]));
      const [q0, q1] = span(5.65, 7.55), foot = face - 6.3;
      k.add('granite', slope([[-face, base], [-foot, base], [-foot, -up + 0.02], [-face, 0]], q1 - q0).rotateY(P / 2).translate((q0 + q1) / 2, 0, 0));
      for (const x of [5.72, 7.48]) rail(s * x, foot + 0.2, s * x, face - 0.1, -up, 0);
      k.box('granite', [span(7.6, mid)[0], base, face - 4.6], [span(7.6, mid)[1], -up + 0.6, face]);
      for (const x of [1.85, 5.6]) bands(base, beam, (m, a, c) => k.part(`post${m}`, m, () => new THREE.CylinderGeometry(0.4, 0.4, c - a, 22).translate(0, (a + c) / 2, 0), s * x, 0, face + 0.42));
    }

    // ---- 中段：後方量體、走廊樓板 ----
    k.box('tile', [-mid, base, hall], [mid, roof, back], (_x, y, z) => (z < hall + 0.1 ? (y < beam ? 0.88 : 0.8) : 0.96));
    k.box('granite', [-7.35, base, face - 0.35], [7.35, 0, hall]);
    for (let i = 1; i < 5; i++) k.box('granite', [-5.6, base, face - 0.35 - 0.32 * i], [5.6, -(up / 5) * i, face - 0.03 - 0.32 * i]);
    for (const f of [2, 3, 4]) k.box('white', [-mid, f * F - 0.3, face + 0.3], [mid, f * F, hall], (_x, y) => (y < f * F - 0.1 ? 0.7 : 0.9));
    k.box('olive', [-mid, beam - 0.05, face + 0.34], [mid, beam + 0.2, hall], under(beam + 0.1));

    // ---- 格框：三組，每組 3 格；每層 3 列 ----
    const groups = [-3.57, 0, 3.57], cell = 1.1, row = F / 3;
    bands(beam, cap, (m, a, c) => {
      const holes: Hole[] = [], f = Math.round(c / F) - 1;
      if (c <= roof + 0.01) {
        for (let j = f === 1 ? 2 : 0; j < 3; j++) for (const g of groups) for (let i = -1; i <= 1; i++) holes.push({ x: g + i * cell - 0.47, y: f * F + j * row + 0.09, w: 0.94, h: row - 0.18 });
        const lo = f === 1 ? f * F + 2 * row + 0.09 : f * F + 0.1;
        for (const x of [-7.55, 6.55]) holes.push({ x, y: lo, w: 1, h: (f + 1) * F - (f === 3 ? 0.09 : 0.3) - lo });
      }
      k.wall(m, -mid, mid, a, c, face + 0.17, 0.34, holes);
    });
    for (const f of [2, 3]) {
      rail(-7.6, face + 0.55, 7.6, face + 0.55, f * F);
      for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) {
        window(x + 0.55, f * F + 0.95, 1.5, 1.7, hall - 0.03, x === 0 ? 'curtain' : 'glass', 0, 2, 2);
        window(x - 0.8, f * F + 0.02, 0.95, 2.3, hall - 0.03, 'dark', 0, 1, 2);
      }
    }
    // ---- 門廊內側的門窗 ----
    for (const x of [-4.9, -3.2, 1.6, 3.3, 5]) { window(x, 0.95, 1.45, 1.15, hall - 0.03, 'dark', 0, 3, 2); window(x, 2.2, 1.45, 1, hall - 0.03, 'glass', 0, 3, 2); }
    window(-1, 0.02, 1.5, 2.15, hall - 0.03, 'dark', 0, 2, 1, 'cream');
    window(-1, 2.25, 1.5, 0.95, hall - 0.03, 'glass', 0, 3, 2);
    for (const x of [-6.2, -4.5, -2.7, -0.9, 0.9, 2.7, 4.5, 6.2]) window(x, F + 0.95, 1.4, 0.8, hall - 0.03, 'glass', 0, 2, 1);

    // ---- 雨庇與中段屋頂 ----
    k.box('olive', [-4, beam + 0.05, face - size('porchReach')], [4, beam + 1.25, face + 0.02], under(beam + 0.1));
    k.box('concrete', [-mid, roof, face + 0.3], [mid, roof + 0.06, back]);
    k.box('tile', [-mid, roof - 0.05, back - 0.3], [mid, cap, back]);
    const deepLid = back + 0.4 - (face - 0.5), lid = (y: number, t: number) => slope([[-mid, y], [0, y + 0.42], [mid, y], [mid, y + t], [0, y + 0.42 + t], [-mid, y + t]], deepLid).translate(0, 0, face - 0.5 + deepLid / 2);
    k.add('red', lid(cap + 0.16, 0.12));
    k.add('beam', lid(cap + 0.05, 0.105));
    for (const [z0, z1] of [[face + 3, face + 7.6], [face + 8, back - 0.2]] as const) solarBed(-mid + 0.3, mid - 0.3, z0, z1, cap + 1.45, cap + 0.95, cap + 0.2);

    // ---- 背面（海側） ----
    const rs = rearAt(-1), rn = rearAt(1), tw = [wing - 5.4, wing + 0.2] as const, drumX = -wing + 3.1, dr = 2.7;
    // 兩翼的雙排窗；1 樓為小窗
    for (const [x0, x1, z] of [[-H + 0.6, -wing - 0.5, rs], [wing + 2.6, H - 0.5, rn]] as const) for (let f = 0; f < 4; f++) {
      const w = x1 - x0, m = (x0 + x1) / 2;
      if (f) { window(m, f * F + 0.85, w, 0.95, z + 0.03, 'glass', 0, 6, 1); window(m, f * F + 1.95, w, 0.95, z + 0.03, 'dark', 0, 6, 1); } else window(m, 1.9, w * 0.5, 0.7, z + 0.03, 'dark', 0, 3, 1);
    }
    for (const [z, y0, y1] of [[back, base, roof], [back, roof, cap]] as const) k.box('tile', [-mid, y0, z - 0.02], [mid, y1, z + 0.02]);
    // 樓梯塔
    k.box('cream', [tw[0], base, back - 0.5], [tw[1], cap + 1.1, rn + 0.35]);
    for (let f = 1; f < 4; f++) window(wing + 1.4, f * F + 1.3, 1, 0.75, rn + 0.03, 'dark', 0, 2, 1);
    // 弧形窗台：1 到 3 樓深色玻璃，頂上是 4 樓的露台
    const bay2 = (rad: number): Point[] => Array.from({ length: n + 1 }, (_, i): Point => { const a = (P * i) / n; return [drumX + rad * Math.cos(a), -back - rad * Math.sin(a)]; });
    k.add('dark', prism([...bay2(dr - 0.12)].reverse(), 0, 3 * F));
    for (let f = 1; f <= 3; f++) k.add('tile', prism([...bay2(dr)].reverse(), f * F - 0.45, f * F + 0.85), under(f * F - 0.42));
    k.add('leaf', prism([...bay2(dr - 0.35)].reverse(), 3 * F + 0.7, 3 * F + 1.05));
    // 4 樓兩個拱形開口與陽台
    for (const x of [-1.6, 3.4]) {
      const arch = new THREE.Shape(); arch.moveTo(-1.35, 0); arch.lineTo(1.35, 0); arch.lineTo(1.35, 1.5); arch.absarc(0, 1.5, 1.35, 0, P, false); arch.closePath();
      k.add('dark', new THREE.ShapeGeometry(arch, fine ? 16 : 6).translate(x, 3 * F + 0.25, back + 0.05));
      for (let f = 1; f < 4; f++) { k.box('tile', [x - 1.6, f * F - 0.25, back], [x + 1.6, f * F + 0.9, back + 1.1], under(f * F - 0.2)); if (f < 3) window(x, f * F + 0.9, 2.6, 1.6, back + 0.05, 'dark', 0, 3, 1); }
    }
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    for (const s of [1, -1]) {
      const span = (a: number, c: number): [number, number] => [Math.min(s * a, s * c), Math.max(s * a, s * c)], rear = rearAt(s);
      k.box('pink', [span(wing, H)[0], base, front], [span(wing, H)[1], cap, front + 0.5]);
      k.box('tile', [span(wing, H)[0], base, front + 0.5], [span(wing, H)[1], cap, rear]);
      k.box('red', [span(wing, H + 0.5)[0], cap, front - 0.5], [span(wing, H + 0.5)[1], cap + 0.4, rear + 0.5]);
      k.box('pink', [span(mid, wing)[0], base, nose], [span(mid, wing)[1], peak, face + 2.4]);
      k.add('pink', new THREE.CylinderGeometry(r, r, peak - base, 14).translate(s * cx, (peak + base) / 2, nose));
      for (const [y0, y1] of lights) k.add('curtain', new THREE.CylinderGeometry(r + 0.04, r + 0.04, y1 - y0, 14, 1, true).translate(s * cx, (y0 + y1) / 2, nose));
      for (let f = 0; f < 4; f++) k.box('dark', [span(H - 0.1, H + 0.04)[0], f * F + 0.95, front + 0.9], [span(H - 0.1, H + 0.04)[1], (f + 1) * F - 0.45, rear - 0.5]);
    }
    k.box('olive', [-mid, base, face], [mid, cap, back]);
    k.box('dark', [-7.35, -up, face - 0.05], [7.35, beam, face + 0.1]);
    k.box('dark', [-5.3, 2 * F - F / 3, face - 0.05], [5.3, roof, face + 0.1]);
    k.box('red', [-mid, cap, face - 0.5], [mid, cap + 0.35, face + 5.5]);
    return k.build(b.id);
  }

  const near = make(true);
  // 字牌由右往左讀；面向正面時，右手邊是區域 X 負向
  [...d.sign].forEach((t, i) => {
    const map = signTexture(128, 128, t, (g) => { g.fillStyle = '#4c5150'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#eceade'; g.font = signFont(104); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 70); });
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.08, 0.08), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
    m.position.set((i - 1.5) * 2.78, roof + 0.78, face - 0.05);
    m.rotation.y = Math.PI;
    m.castShadow = m.receiveShadow = true;
    near.add(m);
  });
  const lod = new THREE.LOD(), far = mass();
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], plinth(b), -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
