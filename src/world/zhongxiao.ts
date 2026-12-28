import * as THREE from 'three';
import type { Building, Detail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { boxes, haunch, Kit, type Hole } from './kit.ts';

const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/**
 * 忠孝樓。區域座標：X 沿建築長向（正向為東北端），Z 正向為中庭側，負向為正面。
 * 尺寸全部來自 campus.json 的 detail.sizes，照片推估的值在那裡標為未核實。
 */
export function buildZhongxiao(b: Building, d: Detail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const F = size('clearHeight') + size('slab'), slab = size('slab'), half = size('length') / 2, bay = size('bay');
  const corridor = size('corridorWidth'), pc = size('porticoCentre'), cw = 0.46;
  const back = size('rearLine'), line = back - size('roomDepth'), rail = line - corridor, col = rail - 0.2;
  const wing = size('wingLength'), pw = size('porticoWidth') / 2, front = col - size('porticoDepth'), top = 2 * F;
  const materials = {
    white: std('#f0eee9'), tan: std('#dccbb0'), concrete: rainable(std('#c9c5bb')), terrazzo: rainable(std('#bdbbb4')), steel: std('#8b8379', { roughness: 0.55, metalness: 0.25 }),
    dark: std('#59605f'), glass: std('#7f9ba0', { roughness: 0.25 }), curtain: std('#a9c4c0', { roughness: 0.5 }), solar: std('#4b5a6b', { roughness: 0.35 }),
    roof: rainable(std('#b9c4ab')), accent: std(b.color), sign: std('#4a4640'),
  };

  function make(fine: boolean) {
    const k = new Kit(materials), P = Math.PI;
    const columnAt = (x: number, z: number, h: number, w = cw) => k.part(`col${h.toFixed(2)}-${w}`, 'white', () => new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), x, 0, z);
    const arch = (x0: number, x1: number, y: number, z: number, r = 0.85, w = cw) => {
      if (!fine) return;
      const key = `arch${r}`, g = () => haunch(r, 0.34);
      k.part(key, 'white', g, x0 + w / 2, y, z);
      k.part(key, 'white', g, x1 - w / 2, y, z, P);
    };
    // 走廊與簷下的柔和暗部：越靠內側、越靠天花越暗
    const inside = (_x: number, y: number, z: number) => {
      const deep = THREE.MathUtils.clamp((z - rail) / corridor, 0, 1), up = (y % F) / F;
      return 1 - 0.13 * deep - 0.1 * deep * up;
    };
    const railing = (x0: number, x1: number, y: number, z: number) => {
      k.box('steel', [x0, y + 0.92, z - 0.035], [x1, y + 0.99, z + 0.035]);
      k.box('steel', [x0, y + 0.1, z - 0.025], [x1, y + 0.14, z + 0.025]);
      if (!fine) return;
      const n = Math.max(1, Math.round((x1 - x0) / 0.15));
      for (let i = 0; i <= n; i++) k.part('baluster', 'steel', () => new THREE.BoxGeometry(0.035, 0.84, 0.035).translate(0, 0.52, 0), x0 + ((x1 - x0) * i) / n, y, z);
    };
    const window = (x: number, y: number, w: number, h: number, z: number, glass: string, turn = 0, panes = 2) => {
      k.part(`${glass}${w}x${h}`, glass, () => new THREE.BoxGeometry(w, h, 0.03), x, y + h / 2, z, turn);
      if (!fine) return;
      k.part(`frame${w}x${h}`, 'white', () => boxes([[0, h / 2 - 0.03, 0, w, 0.06, 0.12], [0, 0.03 - h / 2, 0, w, 0.06, 0.12], ...Array.from({ length: panes + 1 }, (_, i): [number, number, number, number, number, number] => [-w / 2 + 0.03 + ((w - 0.06) * i) / panes, 0, 0, 0.06, h, 0.12])]), x, y + h / 2, z, turn);
    };
    const flight = (x0: number, dir: number, y0: number, z0: number, z1: number) => {
      const n = 11, rise = F / 2 / n, tread = 0.3;
      for (let i = 0; i < n; i++) k.box('terrazzo', [x0 + dir * tread * i, y0 + rise * (i + 1) - 0.3 - (i ? 0 : -0.14), z0], [x0 + dir * tread * (i + 1), y0 + rise * (i + 1), z1], 0.94);
    };
    const flightZ = (z0: number, dir: number, y0: number, x0: number, x1: number) => {
      const n = 11, rise = F / 2 / n, tread = 0.3;
      for (let i = 0; i < n; i++) k.box('terrazzo', [x0, y0 + rise * (i + 1) - 0.3 - (i ? 0 : -0.14), z0 + dir * tread * i], [x1, y0 + rise * (i + 1), z0 + dir * tread * (i + 1)], 0.94);
    };
    const slope = (pts: [number, number][], thick: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);

    // 樓板、天花與出簷屋面
    k.box('terrazzo', [-half, 0, back], [half, 0.12, rail - 0.4], inside);
    k.box('white', [-half, F - slab, back], [half, F, rail - 0.05], (x, y, z) => (y < F - slab / 2 ? inside(x, F - 0.05, z) : 1));
    k.box('white', [-half, top - 0.02, back], [half, top + 0.1, rail - 0.4], (x, _y, z) => inside(x, top - 0.05, z));
    const eave = (x0: number, x1: number, z0: number, z1: number, y = top) => {
      k.box('concrete', [x0, y + 0.1, z0], [x1, y + 0.52, z1], (_x, yy) => (yy < y + 0.2 ? 0.8 : 1));
      k.box('accent', [x0 - 0.02, y + 0.52, z0 - 0.02], [x1 + 0.02, y + 0.62, z1 + 0.02]);
      k.box('roof', [x0 + 0.3, y + 0.55, z0 + 0.3], [x1 - 0.3, y + 0.66, z1 - 0.3]);
    };
    eave(-half - 1.1, half + 1.1, col - 1.1, back + 1.1);

    // 正面柱列：門廊西南側 4 間、東北側 5 間
    const lines: number[] = [];
    for (let i = 0; i <= d.baysSouthWest; i++) lines.push(pc - pw - i * bay);
    for (let i = 0; i <= d.baysNorthEast; i++) lines.push(pc + pw + i * bay);
    lines.sort((a, c) => a - c);
    for (const x of lines) columnAt(x, col, top);
    const bayPanel = (x0: number, x1: number, first: boolean) => {
      const a = x0 + cw / 2, c = x1 - cw / 2, w = (c - a - 0.75) / 2;
      const slot = (x: number): Hole => ({ x, y: 0.34, w, h: 0.44, round: 0.36 });
      k.wall('tan', a, c, 0, 0.95, col, 0.16, fine ? [slot(a + 0.25), slot(a + 0.5 + w)] : []);
      k.wall('tan', a, c, F - 0.62, F + (first ? 1.05 : 0.12), col, 0.18);
      if (!first) railing(a, c, F + 0.1, col);
      arch(x0, x1, top, col);
    };
    lines.forEach((x, i) => {
      const n = lines[i + 1];
      if (n === undefined || n - x > bay + 0.1) return;
      bayPanel(x, n, Math.abs(x - (pc + pw)) < 0.1 || Math.abs(n - (pc - pw)) < 0.1);
    });
    // 走廊橫梁
    if (fine) for (let x = -half + 0.2; x < half; x += bay) for (const y of [F - slab, top]) {
      k.box('white', [x - 0.14, y - 0.42, line], [x + 0.14, y, rail - 0.2], 0.92);
      if (y === top) k.part('beamArch', 'white', () => haunch(0.6, 0.26).rotateY(-P / 2), x, y - 0.42, rail);
    }

    // 教室與辦公室：走廊側與中庭側
    const hall = [pc - 3.2, pc + 3.2] as const, n = Math.round((2 * half) / bay), step = (2 * half) / n;
    for (const y of [0, F]) {
      const inner: Hole[] = [], outer: Hole[] = [];
      for (let i = 0; i < n; i++) {
        const c = -half + step * (i + 0.5), open = y === 0 && c > hall[0] - 1.9 && c < hall[1] + 1.9;
        if (!open) {
          inner.push({ x: c - 1.75, y: y + 1, w: 2.1, h: 1.6 }, { x: c + 0.75, y: y + 0.13, w: 0.95, h: 2.47 });
          window(c - 0.7, y + 1, 2.1, 1.6, line + 0.02, 'glass', 0, 4);
          k.part('door', 'steel', () => new THREE.BoxGeometry(0.95, 2.47, 0.06), c + 1.225, y + 1.365, line + 0.04);
          if (i > 0) for (const s of [-1, 1]) {
            outer.push({ x: c + s * 0.98 - 0.62, y: y + 0.75, w: 1.24, h: 1.95 });
            window(c + s * 0.98, y + 0.75, 1.24, 1.95, back - 0.02, 'curtain');
          }
        }
        k.box('tan', [-half + step * i - 0.3, y + 0.12, line - 0.28], [-half + step * i + 0.3, y + F - slab, line], inside);
      }
      const gap: Hole[] = y ? [] : [{ x: hall[0], y: 0.13, w: hall[1] - hall[0], h: 2.6 }];
      k.wall('tan', -half, half, y + 0.12, y + F - (y ? 0 : slab), line, 0.22, [...inner, ...gap], inside);
      k.wall('tan', -half, half, y, y + F, back, 0.24, [...outer, ...gap]);
    }
    k.box('concrete', [-half, 0.02, back + 0.13], [-half + step - 0.25, top - 0.02, back + 0.17]);
    for (const x of hall) k.box('tan', [x - 0.1, 0.12, line], [x + 0.1, F - slab, back], 0.75);
    for (let i = 0; i <= n; i++) {
      const x = -half + step * i;
      k.part('pilaster', 'white', () => new THREE.BoxGeometry(0.42, top, 0.5).translate(0, top / 2, 0), x, 0, back + 0.2);
      if (i < n) arch(x, x + step, top, back + 0.28, 0.7, 0.42);
    }

    // 東北端：米黃磚牆與高窗；西南端：無窗牆與水平勾縫
    const ribbonHoles = (z0: number, z1: number): Hole[] => [F - 0.62, top - 0.62].map((y) => ({ x: z0 + 0.35, y, w: z1 - z0 - 0.7, h: 0.5 }));
    for (const [z0, z1] of [[line, back], [rail, line]] as const) {
      const holes = ribbonHoles(z0, z1);
      k.sideWall('tan', z0, z1, 0, top, half - 0.12, 0.24, holes);
      for (const h of holes) window(half - 0.14, h.y, +h.w.toFixed(2), 0.5, h.x + h.w / 2, 'glass', P / 2, z1 === back ? 9 : 3);
    }
    for (const z of [line, back - 0.2]) k.box('white', [half - 0.1, 0, z - 0.22], [half + 0.22, top, z + 0.22]);
    k.sideWall('white', line, back, 0, top, -half + 0.12, 0.24);
    if (fine) for (let i = 1; i < 6; i++) k.box('concrete', [-half - 0.02, (top * i) / 6 - 0.02, line], [-half + 0.02, (top * i) / 6 + 0.02, back]);

    // 兩端樓梯：實測梯寬與平台
    const sw = size('sideStairWidth'), lw = size('sideLandingWidth'), ld = size('sideLandingDepth'), out = rail - lw - 0.35;
    for (const s of [-1, 1]) {
      const at = (e: number) => s * (half - e), span = (e0: number, e1: number): [number, number] => [Math.min(at(e0), at(e1)), Math.max(at(e0), at(e1))];
      const c1 = wing - 0.25, c2 = c1 - ld - 3.3 - 0.1, posts = [0.25, c2, c1], yl = F / 2;
      for (const e of posts) columnAt(at(e), out, top);
      columnAt(at(0.25), rail - 0.2, top);
      columnAt(at(c1), rail - 0.2, top);
      const [w0, w1] = span(c2, c1);
      k.wall('white', w0, w1, 0, top, rail - 0.1, 0.18);
      eave(...span(-1.1, wing + 0.9), out - 1.1, col - 0.6);
      k.box('white', [span(0, wing)[0], top - 0.02, out], [span(0, wing)[1], top + 0.1, rail], 0.84);
      flight(at(c2), -s, 0, rail - 0.25 - sw, rail - 0.25);
      k.box('terrazzo', [at(c1 - 0.1), yl - 0.22, out + 0.1], [at(c1 - ld), yl, rail - 0.2], 0.94);
      flight(at(c2 + 3.3), s, yl, out + 0.1, out + 0.1 + sw);
      const [n0, n1] = span(0, c2);
      k.box('white', [n0, F - slab, out], [n1, F, rail], (_x, y) => (y < F - 0.1 ? 0.78 : 1));
      railing(n0 + 0.4, n1 - 0.2, F, out);
      k.box('white', [n0, F - 0.55, out - 0.1], [n1, F + 0.08, out + 0.1]);
      // 沿梯段斜上的欄牆
      k.add('tan', slope([[at(c1 - 0.1), 0], [at(c2), 0], [at(c2), F + 0.95], [at(c2 + 3.3), yl + 0.95], [at(c1 - 0.1), yl + 0.95]], 0.16).translate(0, 0, out));
      k.add('concrete', slope([[at(c2), F + 0.95], [at(c2 + 3.3), yl + 0.95], [at(c2 + 3.3), yl + 0.2], [at(c2), F + 0.2]], 0.14).translate(0, 0, out + 0.2 + sw));
      k.sideWall('tan', out, rail - 0.2, 0, yl + 0.95, at(c1), 0.16);
      arch(...span(c1, c2), top, out);
      arch(...span(c2, 0.25), top, out);
      if (fine) k.part('stairArch', 'white', () => haunch(0.85, 0.34).rotateY(P / 2), at(c1), top, rail - 0.42);
    }

    // 門廊：高柱、弧形托座與左右對稱的主樓梯
    const high = size('porticoHeight'), mw = size('mainStairWidth'), md = size('mainLandingDepth'), ml = size('mainLandingWidth'), inn = pw - ml - 0.1, mid = 3.2;
    const offs = [-pw, -inn, -mid, mid, inn, pw];
    for (const z of [front, front + 5.4]) for (const o of offs) if (z === front || Math.abs(o) !== mid) columnAt(pc + o, z, high, 0.6);
    offs.slice(1).forEach((o, i) => arch(pc + offs[i]!, pc + o, high, front, 1.15, 0.6));
    for (const [a, c] of [[-pw, -inn], [-inn, inn], [inn, pw]] as const) arch(pc + a, pc + c, high, front + 5.4, 1.15, 0.6);
    k.box('white', [pc - pw - 1.5, high - 0.01, front - 1.5], [pc + pw + 1.5, high + 0.1, col + 0.8], 0.86);
    k.box('tan', [pc - pw - 1.6, high, front - 1.6], [pc + pw + 1.6, high + 0.95, col + 0.9]);
    k.box('accent', [pc - pw - 1.62, high + 0.95, front - 1.62], [pc + pw + 1.62, high + 1.05, col + 0.92]);
    k.box('roof', [pc - pw - 1.3, high + 1, front - 1.3], [pc + pw + 1.3, high + 1.09, col + 0.6]);
    k.box('tan', [pc - mid + 0.3, F * 2 + 0.25, front - 0.12], [pc + mid - 0.3, F * 2 + 1.75, front + 0.12]);
    for (const s of [-1, 1]) {
      const x0 = pc + s * inn, x1 = pc + s * pw, yl = F / 2, zl = front + 0.3 + md, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
      const X = (e: number) => x0 + s * e;
      k.box('terrazzo', [lo, yl - 0.22, front], [hi, yl, zl], 0.94);
      k.wall('tan', lo + 0.3, hi - 0.3, 0, yl + 1.1, front, 0.18);
      flightZ(zl + 3.3, -1, 0, X(0.1), X(0.1 + mw));
      flightZ(zl, 1, yl, X(ml - mw), X(ml));
      k.box('white', [lo, F - slab, zl + 3.3], [hi, F, rail], (_x, y) => (y < F - 0.1 ? 0.78 : 1));
      const side = (x: number, y0: number, y1: number, low: number) => k.add('tan', slope([[-zl, yl + 1.05], [-zl - 3.3, F + 1.05], [-zl - 3.3, y1], [-zl, y0]], 0.16).rotateY(P / 2).translate(x, low, 0));
      side(x1, 0, 0, 0);
      side(X(0.1 + mw + 0.25), yl, F, 0);
      k.sideWall('tan', front, zl, 0, yl + 1.05, x1, 0.16);
      k.sideWall('tan', zl + 3.3, rail, F - 0.6, F + 1.05, x1, 0.16);
      k.sideWall('tan', front, zl, yl - 0.4, yl + 1.05, x0, 0.16);
      railing(Math.min(x0, X(mw + 0.2)), Math.max(x0, X(mw + 0.2)), F, zl + 3.35);
    }
    k.wall('white', pc - inn, pc + inn, F - 0.5, F + 0.1, col, 0.2);
    railing(pc - inn, pc + inn, F + 0.06, col);

    // 屋頂太陽能板：沿長向的雙坡
    const zr = (line + back) / 2 - 0.6;
    for (const s of [-1, 1]) {
      const wide = 4.6, tilt = 0.17, y = top + 1.95;
      if (!fine) { k.add('solar', new THREE.BoxGeometry(2 * half - 3, 0.06, wide).rotateX(s * tilt).translate(0, y - 0.4, zr + s * (wide / 2 + 0.08))); continue; }
      const count = Math.floor((2 * half - 3) / 1.7);
      for (let i = 0; i < count; i++) for (let j = 0; j < 4; j++) {
        const r = 0.6 + j * 1.13;
        k.part(`solar${s}`, 'solar', () => new THREE.BoxGeometry(1.64, 0.05, 1.08).rotateX(s * tilt), -half + 2.4 + i * 1.7, y - r * Math.sin(tilt), zr + s * (r * Math.cos(tilt) + 0.06));
      }
      for (let i = 0; i <= 18; i++) k.part('strut', 'steel', () => new THREE.BoxGeometry(0.09, 0.8, 0.09).translate(0, 0.4, 0), -half + 2 + (i * (2 * half - 4)) / 18, top + 0.6, zr + s * 4.1);
    }

    // 中庭側平台、欄牆與台階
    const [p0, p1] = d.terrace, [s0, s1] = d.steps, deep = 1.9;
    k.box('concrete', [p0, 0, back + 0.1], [p1, 0.5, back + deep], 0.97);
    for (const [a, c] of [[p0, s0], [s1, p1]] as const) {
      const m = Math.max(1, Math.round((c - a) / 2.3)), w = (c - a) / m;
      k.wall('tan', a, c, 0.5, 1.35, back + deep, 0.16, fine ? Array.from({ length: m }, (_, i) => ({ x: a + w * i + 0.3, y: 0.74, w: w - 0.6, h: 0.42, round: 0.34 })) : []);
    }
    for (let i = 0; i < 4; i++) k.box('concrete', [s0, 0, back + deep], [s1, 0.5 - i * 0.125, back + deep + 0.35 * (i + 1)], 0.97);
    return k.build(b.id);
  }

  function mass() {
    const k = new Kit(materials);
    k.box('white', [-half, 0, rail], [half, top, back]);
    k.box('concrete', [-half - 1.1, top, col - 1.1], [half + 1.1, top + 0.55, back + 1.1]);
    k.box('accent', [-half - 1.12, top + 0.55, col - 1.12], [half + 1.12, top + 0.65, back + 1.12]);
    k.box('tan', [pc - pw - 1.6, size('porticoHeight') + 0.1, front - 1.6], [pc + pw + 1.6, size('porticoHeight') + 0.95, col]);
    for (const s of [-1, 1]) k.box('white', [s * (half - wing), 0, rail - 4], [s * half, top, rail]);
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = mass();
  const near = make(true);
  near.add(signboard(pc, 2 * F + 1, front - 0.14));
  lod.addLevel(near, 0);
  lod.addLevel(make(false), 150, 0.08);
  lod.addLevel(far, 330, 0.08);
  lod.position.set(d.origin[0], 0, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}

/** 門廊上的樓名 */
function signboard(x: number, y: number, z: number) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const g = c.getContext('2d')!;
  g.fillStyle = '#dccbb0';
  g.fillRect(0, 0, 768, 192);
  [...'忠孝樓'].forEach((t, i) => {
    g.fillStyle = '#4a4640';
    g.fillRect(100 + i * 212, 24, 144, 144);
    g.fillStyle = '#efe3c4';
    g.font = '700 112px "Noto Serif TC", "LXGW WenKai TC", serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, 172 + i * 212, 100);
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  m.position.set(x, y, z);
  m.rotation.y = Math.PI;
  return m;
}
