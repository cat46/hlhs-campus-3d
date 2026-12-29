import * as THREE from 'three';
import type { Sports } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';

const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => rainable(new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true, ...extra }));

const leaf = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true });

/** 籃球場、網球場與田徑場看台。區域座標與藝能大樓相同：X 正向東北、Z 正向海側。位置依空拍圖推估。 */
export function buildSports(d: Sports) {
  const k = new Kit({
    green: mat('#a8bba6'), blue: mat('#93adc4'), red: mat('#c49a90'), line: mat('#edece6'), net: mat('#565f60', { transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }),
    fence: mat('#7391ae'), wall: mat('#6f9078'), grey: mat('#b4b6b2'), post: mat('#8c908f'), pad: mat('#6689a8'), board: mat('#f0eee9'), sand: mat('#dcd6c6'),
    seatA: mat('#9dbbd0'), seatB: mat('#86a5c2'), aisle: mat('#ece5cf'), sun: mat('#d9c37c'), orange: mat('#cf9f7c'), wine: mat('#b3817c'), white: mat('#ebe9e3'), step: mat('#d3cfc5'), soil: mat('#a3ad93'), ground: mat('#d2d0c9'), leafA: leaf('#bcc088'), leafB: leaf('#93a681'), mesh: mat('#8c908f', { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
  });
  const pad = (m: string, x0: number, z0: number, x1: number, z1: number, y: number, deep = 0.12) => k.box(m, [x0, y - deep, z0], [x1, y, z1]);
  const stroke = (x0: number, z0: number, x1: number, z1: number, y: number) => pad('line', Math.min(x0, x1) - 0.05, Math.min(z0, z1) - 0.05, Math.max(x0, x1) + 0.05, Math.max(z0, z1) + 0.05, y, 0.03);
  const frame = (x0: number, z0: number, x1: number, z1: number, y: number) => { stroke(x0, z0, x1, z0, y); stroke(x0, z1, x1, z1, y); stroke(x0, z0, x0, z1, y); stroke(x1, z0, x1, z1, y); };
  const ring = (m: string, x: number, z: number, r0: number, r1: number, y: number, from = 0, span = Math.PI * 2) => k.add(m, new THREE.RingGeometry(r0, r1, 40, 1, from, span).rotateX(-Math.PI / 2).translate(x, y, z));
  /** 圍網：立柱加布面 */
  const screen = (m: string, x0: number, z0: number, x1: number, z1: number, h: number, y = 0) => {
    const len = Math.hypot(x1 - x0, z1 - z0), turn = -Math.atan2(z1 - z0, x1 - x0), n = Math.max(1, Math.round(len / 3.5));
    k.add(m, new THREE.BoxGeometry(len, h, 0.06).rotateY(turn).translate((x0 + x1) / 2, y + h / 2 + 0.15, (z0 + z1) / 2));
    for (let i = 0; i <= n; i++) k.part(`fencePost${h}`, 'post', () => new THREE.BoxGeometry(0.09, h + 0.3, 0.09).translate(0, (h + 0.3) / 2, 0), x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n);
  };

  // ---- 網球場 ----
  {
    const [x0, z0, x1, z1] = d.tennis.pad, y = 0.14;
    pad('green', x0, z0, x1, z1, y, 0.3);
    for (const [a, c, e, f] of d.tennis.courts) {
      const m = (a + e) / 2, zc = (c + f) / 2, L = 11.885, w = 5.485, s = 4.115, t = y + 0.055;
      pad('blue', a, c, e, f, y + 0.04);
      frame(m - L, zc - w, m + L, zc + w, t);
      for (const q of [-s, s]) stroke(m - L, zc + q, m + L, zc + q, t);
      for (const q of [-6.4, 6.4]) stroke(m + q, zc - s, m + q, zc + s, t);
      stroke(m - 6.4, zc, m + 6.4, zc, t);
      k.box('net', [m - 0.02, y, zc - w - 0.9], [m + 0.02, y + 0.98, zc + w + 0.9]);
      k.box('line', [m - 0.03, y + 0.95, zc - w - 0.9], [m + 0.03, y + 1.03, zc + w + 0.9]);
      for (const q of [-1, 1]) k.box('post', [m - 0.05, y, zc + q * (w + 0.9) - 0.05], [m + 0.05, y + 1.1, zc + q * (w + 0.9) + 0.05]);
    }
    const half = z0 + (z1 - z0) * 0.55;
    screen('wall', x1, z0 + 2.5, x1, half, 1.7);
    screen('wall', x1, half, x1, z1, 3);
    screen('fence', x0, z0, x0 + 14, z0, 2.8);
    screen('fence', x1 - 7, z0, x1, z0, 2);
    screen('mesh', x0, z1, x1, z1, 2.8);
    screen('fence', x0, z0, x0, z0 + 9, 2.8);
    screen('mesh', x0, z0 + 9, x0, z1, 2.8);
    // 場邊的休息棚
    const a = x0 + 14.5, c = x1 - 7.5;
    k.add('grey', new THREE.BoxGeometry(c - a, 0.12, 2.4).rotateX(-0.12).translate((a + c) / 2, 2.5, z0 + 0.6));
    for (let i = 0; i <= 4; i++) k.box('post', [a + 0.3 + ((c - a - 0.6) * i) / 4 - 0.06, 0, z0 - 0.3], [a + 0.3 + ((c - a - 0.6) * i) / 4 + 0.06, 2.45, z0 - 0.18]);
    k.box('grey', [a + 0.5, y, z0 + 0.5], [c - 0.5, 0.55, z0 + 0.95]);
  }

  // ---- 籃球場 ----
  {
    const [x0, z0, x1, z1] = d.basketball.pad, n = d.basketball.courts, pitch = (z1 - z0) / n, y = 0.14, m = (x0 + x1) / 2, L = 14, w = pitch / 2 - 0.55, t = y + 0.055;
    pad('red', x0, z0, x1, z1, y, 0.3);
    for (let i = 0; i < n; i++) {
      const zc = z0 + pitch * (i + 0.5);
      pad('green', m - L, zc - w, m + L, zc + w, y + 0.04);
      frame(m - L, zc - w, m + L, zc + w, t);
      stroke(m, zc - w, m, zc + w, t);
      ring('red', m, zc, 0, 1.75, t - 0.005);
      ring('line', m, zc, 1.75, 1.85, t);
      for (const s of [-1, 1]) {
        const at = m + s * L, from = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        frame(at, zc - 2.45, at - s * 5.8, zc + 2.45, t);
        ring('line', at - s * 5.8, zc, 1.75, 1.85, t, from, Math.PI);
        ring('line', at - s * 1.6, zc, w - 0.7, w - 0.6, t, from, Math.PI);
        // 籃架：藍色護墊、斜臂、籃板與籃框
        k.part('hoopPad', 'pad', () => new THREE.BoxGeometry(0.5, 2, 0.5).translate(0, 1, 0), at + s * 1.3, 0, zc);
        k.part('hoopArm', 'post', () => new THREE.BoxGeometry(2.5, 0.18, 0.18).rotateZ(-0.28).translate(-1.1, 3.05, 0), at + s * 1.3, 0, zc, s > 0 ? 0 : Math.PI);
        k.part('hoopPole', 'post', () => new THREE.BoxGeometry(0.2, 2.8, 0.2).translate(0, 1.4, 0), at + s * 1.3, 0, zc);
        k.part('board', 'board', () => new THREE.BoxGeometry(0.06, 1.05, 1.8).translate(0, 3.4, 0), at - s * 1.2, 0, zc);
        k.part('rim', 'red', () => new THREE.TorusGeometry(0.23, 0.02, 6, 16).rotateX(Math.PI / 2).translate(-0.3, 3.05, 0), at - s * 1.2, 0, zc, s > 0 ? 0 : Math.PI);
      }
    }
    screen('mesh', x1 + 0.9, z0, x1 + 0.9, z1 - 3, 1.7);
    screen('mesh', x0 - 0.8, z0, x0 - 0.8, z1, 1.7);
  }

  // ---- 籃球場往田徑場的門，平常鎖住 ----
  {
    const [x, z0, z1] = d.gate.at, m = (z0 + z1) / 2, h = 1.95;
    screen('mesh', x, d.basketball.pad[3], x, z0, 1.7);
    screen('mesh', x, z1, d.tennis.pad[0], d.tennis.pad[1], 1.7);
    for (const z of [z0, z1]) k.box('post', [x - 0.07, 0, z - 0.07], [x + 0.07, h + 0.15, z + 0.07]);
    for (const [a, c] of d.gate.open.value ? [] : [[z0 + 0.09, m - 0.02], [m + 0.02, z1 - 0.09]] as const) {
      for (const y of [0.12, 1, h - 0.05]) k.box('post', [x - 0.025, y, a], [x + 0.025, y + 0.05, c]);
      for (const z of [a, c - 0.05]) k.box('post', [x - 0.025, 0.12, z], [x + 0.025, h, z + 0.05]);
      k.box('mesh', [x - 0.01, 0.15, a], [x + 0.01, h, c]);
    }
    if (!d.gate.open.value) k.box('sun', [x - 0.07, 0.94, m - 0.07], [x + 0.07, 1.1, m + 0.07]);
  }

  // ---- 排球場：與籃球場相連，靠馬路側有看台與綠籬 ----
  {
    const v = d.volleyball, [x0, z0, x1, z1] = v.pad, [a, c, e, f] = v.court, y = 0.14, t = y + 0.055, m = (a + e) / 2;
    pad('red', x0, z0, x1, z1, y, 0.3);
    pad('green', a, c, e, f, y + 0.04);
    frame(a, c, e, f, t);
    stroke(m, c, m, f, t);
    for (const q of [-3, 3]) stroke(m + q, c, m + q, f, t);
    k.box('net', [m - 0.02, y + 1.4, c - 0.7], [m + 0.02, y + 2.35, f + 0.7]);
    k.box('line', [m - 0.03, y + 2.32, c - 0.7], [m + 0.03, y + 2.4, f + 0.7]);
    for (const z of [c - 0.75, f + 0.75]) k.box('pad', [m - 0.07, y, z - 0.07], [m + 0.07, y + 2.45, z + 0.07]);
    const [sx0, sz0, sx1, sz1] = v.steps, n = 3, run = (sz1 - sz0) / n, up = 0.4;
    for (let i = 0; i < n; i++) k.box('step', [sx0, -0.3, sz0], [sx1, up * (i + 1), sz1 - run * i]);
    const [hx0, hz0, hx1, hz1] = v.hedge;
    k.box('soil', [hx0, -0.3, hz0], [hx1, up * n - 0.05, hz1]);
    for (let i = 0, x = hx0 + 1; x < hx1 - 0.5; x += 1.5, i++) for (const j of [0, 1]) k.part(j ? 'hedgeB' : 'hedgeA', j ? 'leafB' : 'leafA', () => new THREE.IcosahedronGeometry(1.15, 1).scale(1, 0.8, 1).translate(0, 0.5, 0), x + (j ? 0.6 : 0), up * n - 0.05, hz0 + (j ? 3.4 : 1.3) + ((i * 7) % 5) * 0.12, i * 1.3);
    pad('ground', ...v.plaza, 0.06, 0.2);
    k.box('grey', [x1 + 0.6, -0.3, z0 - 1], [x1 + 0.85, 1.1, z1 + 6]);
    screen('mesh', x1 + 0.72, z0 - 1, x1 + 0.72, z1, 1.5, 0.95);
    screen('mesh', x0 - 0.3, z0, x0 - 0.3, z1, 1.7);
  }
  for (const [x, z] of d.lamps) { k.part('lamp', 'post', () => new THREE.CylinderGeometry(0.11, 0.17, 10, 8).translate(0, 5, 0), x, 0, z); k.part('lampHead', 'pad', () => new THREE.BoxGeometry(1.5, 0.3, 0.4).translate(0, 9.7, 0), x, 0, z); }

  // ---- 看台：分段換色，段與段之間是米色走道 ----
  for (const s of d.stands) {
    const steps = s.steps, run = s.depth / steps, up = s.rise / steps, colours = s.colours, seg = (s.to - s.from) / s.sections;
    const [ox, oz] = { x: [0, 1], z: [1, 0] }[s.axis] as [number, number];
    /** a：沿看台方向的起訖；q：往外退的距離 */
    const put = (m: string, a0: number, a1: number, q0: number, q1: number, y0: number, y1: number) => {
      const lo = s.at + s.outward * q0, hi = s.at + s.outward * q1;
      if (s.axis === 'z') k.box(m, [Math.min(lo, hi), y0, a0], [Math.max(lo, hi), y1, a1]); else k.box(m, [a0, y0, Math.min(lo, hi)], [a1, y1, Math.max(lo, hi)]);
    };
    if (s.raise) put('white', s.from, s.to, 0, s.depth, -0.7, s.raise);
    for (let j = 0; j < steps; j++) {
      const y = s.raise + up * (j + 1), miter = s.miter ? run * (j + 0.5) : 0;
      for (let i = 0; i < s.sections; i++) put(colours.length > 2 ? colours[Math.floor((j * colours.length) / steps)]! : colours[i % colours.length]!, s.from + seg * i + 0.75 - (i === 0 && ox + oz ? miter * (s.miter < 0 ? 1 : 0) : 0), s.from + seg * (i + 1) - 0.75 + (i === s.sections - 1 && s.miter > 0 ? miter : 0), run * j, s.depth, s.raise ? s.raise : -0.7, y);
      for (let i = 0; i <= s.sections; i++) { if ((i === 0 && s.miter < 0) || (i === s.sections && s.miter > 0)) continue; put('aisle', s.from + seg * i - 0.75, s.from + seg * i + 0.75, run * j, s.depth, s.raise ? s.raise : -0.7, y - 0.02); }
    }
  }
  // 跑道外側的跳遠助跑道與沙坑
  { const [x0, z0, x1, z1] = d.runway; pad('red', x0, z0, x1, z1, -0.08); for (const x of [x0 - 8, x1]) pad('sand', x, z0 - 0.8, x + 8, z1 + 0.8, -0.075); }

  const g = k.build();
  g.position.set(d.origin[0], 0, -d.origin[1]);
  g.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(d.heading);
  return g;
}
