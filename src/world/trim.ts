import * as THREE from 'three';
import { rainable } from '../light/rain.ts';
import { boxes, haunch, type Kit } from './kit.ts';
import { signFont, signTexture } from './sign.ts';

const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true, ...extra });

/** 校舍共用的材質；accent 是各棟代表色 */
export const palette = (accent: string, roof = '#c5c2b9') => ({
  white: std('#f0eee9'), tan: std('#dccbb0'), concrete: rainable(std('#c9c5bb')), terrazzo: rainable(std('#bdbbb4')), steel: std('#8b8379', { roughness: 0.55, metalness: 0.25 }),
  dark: std('#59605f'), glass: std('#7f9ba0', { roughness: 0.25 }), curtain: std('#a9c4c0', { roughness: 0.5 }), solar: std('#4b5a6b', { roughness: 0.35 }),
  roof: rainable(std(roof)), accent: std(accent), louver: std('#6d645c', { roughness: 0.6 }), block: std('#9a9b98'), stone: std('#a3a5a3'), beam: std('#5a5654'),
  bars: std('#5b8794', { roughness: 0.6 }), handrail: std('#6f4a42', { roughness: 0.6 }),
  pane: std('#eef0ec', { transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
});

/** 忠孝、仁愛兩棟共同的構件：柱、拱角、欄杆、窗、梯段、屋簷、太陽能板 */
export function trim(k: Kit, fine: boolean, F: number) {
  const P = Math.PI, cw = 0.46;
    const columnAt = (x: number, z: number, h: number, w = cw, y0 = 0) => k.part(`col${(h - y0).toFixed(2)}-${w}`, 'white', () => new THREE.BoxGeometry(w, h - y0, w).translate(0, (h - y0) / 2, 0), x, y0, z);
    const arch = (x0: number, x1: number, y: number, z: number, r = 0.85, w = cw) => {
      if (!fine) return;
      const key = `arch${r}`, g = () => haunch(r, 0.34);
      k.part(key, 'white', g, x0 + w / 2, y, z);
      k.part(key, 'white', g, x1 - w / 2, y, z, P);
    };
    const railing = (x0: number, x1: number, y: number, z: number) => {
      k.box('steel', [x0, y + 0.92, z - 0.035], [x1, y + 0.99, z + 0.035]);
      k.box('steel', [x0, y + 0.1, z - 0.025], [x1, y + 0.14, z + 0.025]);
      if (!fine) return;
      const n = Math.max(1, Math.round((x1 - x0) / 0.15));
      for (let i = 0; i <= n; i++) k.part('baluster', 'steel', () => new THREE.BoxGeometry(0.035, 0.84, 0.035).translate(0, 0.52, 0), x0 + ((x1 - x0) * i) / n, y, z);
    };
    const window = (x: number, y: number, w: number, h: number, z: number, glass: string, turn = 0, panes = 2, rows = 1, frame = 'white') => {
      k.part(`${glass}${w}x${h}`, glass, () => new THREE.BoxGeometry(w, h, 0.03), x, y + h / 2, z, turn);
      if (!fine) return;
      k.part(`frame${w}x${h}-${rows}-${panes}-${frame}`, frame, () => boxes([[0, h / 2 - 0.03, 0, w, 0.06, 0.12], [0, 0.03 - h / 2, 0, w, 0.06, 0.12], ...Array.from({ length: panes + 1 }, (_, i): [number, number, number, number, number, number] => [-w / 2 + 0.03 + ((w - 0.06) * i) / panes, 0, 0, 0.06, h, 0.12]), ...Array.from({ length: rows - 1 }, (_, i): [number, number, number, number, number, number] => [0, -h / 2 + (h * (i + 1)) / rows, 0, w, 0.05, 0.1])]), x, y + h / 2, z, turn);
    };
    /** 直桿欄杆（材質 rail 由各棟提供），可沿任意方向與坡度 */
    const rail = (x0: number, z0: number, x1: number, z1: number, y0: number, y1 = y0) => {
      const run = Math.hypot(x1 - x0, z1 - z0), len = Math.hypot(run, y1 - y0), turn = -Math.atan2(z1 - z0, x1 - x0);
      for (const [h, t] of [[1.02, 0.07], [0.12, 0.05]] as const) k.add('rail', new THREE.BoxGeometry(len, t, 0.06).rotateZ(Math.atan2(y1 - y0, run)).rotateY(turn).translate((x0 + x1) / 2, (y0 + y1) / 2 + h, (z0 + z1) / 2));
      if (!fine) return;
      const n = Math.max(1, Math.round(run / 0.17));
      for (let i = 0; i <= n; i++) k.part('hbar', 'rail', () => new THREE.BoxGeometry(0.045, 0.9, 0.03).translate(0, 0.57, 0), x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, z0 + ((z1 - z0) * i) / n, turn);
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

    const eave = (x0: number, x1: number, z0: number, z1: number, y: number, face = 'concrete') => {
      k.box(face, [x0, y + 0.1, z0], [x1, y + 0.52, z1], (_x, yy) => (yy < y + 0.2 ? 0.8 : 1));
      k.box('accent', [x0 - 0.02, y + 0.52, z0 - 0.02], [x1 + 0.02, y + 0.62, z1 + 0.02]);
      k.box('roof', [x0 + 0.3, y + 0.55, z0 + 0.3], [x1 - 0.3, y + 0.66, z1 - 0.3]);
    };
    /** 屋頂長向的雙坡太陽能板 */
    const solarRoof = (x0: number, x1: number, zr: number, top: number) => {
      for (const s of [-1, 1]) {
        const wide = 4.6, tilt = 0.17, y = top + 1.95;
        if (!fine) { k.add('solar', new THREE.BoxGeometry(x1 - x0, 0.06, wide).rotateX(s * tilt).translate((x0 + x1) / 2, y - 0.4, zr + s * (wide / 2 + 0.08))); continue; }
        const count = Math.floor((x1 - x0) / 1.7);
        for (let i = 0; i < count; i++) for (let j = 0; j < 4; j++) {
          const r = 0.6 + j * 1.13;
          k.part(`solar${s}`, 'solar', () => new THREE.BoxGeometry(1.64, 0.05, 1.08).rotateX(s * tilt), x0 + 0.9 + i * 1.7, y - r * Math.sin(tilt), zr + s * (r * Math.cos(tilt) + 0.06));
        }
        for (let i = 0; i <= 18; i++) k.part('strut', 'steel', () => new THREE.BoxGeometry(0.09, 0.6, 0.09).translate(0, 0.3, 0), x0 + 0.5 + (i * (x1 - x0 - 1)) / 18, top + 0.6, zr + s * 4.1);
      }
    };
    /** 單斜的太陽能板：z0 側高度 y0、z1 側高度 y1，底下以細柱撐到 floor */
    const solarBed = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, floor: number) => {
      const run = Math.hypot(z1 - z0, y1 - y0), tilt = -Math.atan2(y1 - y0, z1 - z0);
      if (!fine) { k.add('solar', new THREE.BoxGeometry(x1 - x0, 0.06, run).rotateX(tilt).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); return; }
      const n = Math.max(1, Math.round((x1 - x0) / 1.7)), m = Math.max(1, Math.round(run / 1.05)), w = (x1 - x0) / n, h = run / m;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const t = (j + 0.5) / m; k.part(`bed${w.toFixed(3)}x${h.toFixed(3)}@${tilt.toFixed(3)}`, 'solar', () => new THREE.BoxGeometry(w - 0.05, 0.05, h - 0.05).rotateX(tilt), x0 + w * (i + 0.5), y0 + (y1 - y0) * t, z0 + (z1 - z0) * t); }
      const q = Math.max(1, Math.round((x1 - x0) / 4));
      for (let i = 0; i <= q; i++) for (const [z, y] of [[z0 + 0.4, y0], [z1 - 0.4, y1]] as const) { const x = x0 + 0.3 + ((x1 - x0 - 0.6) * i) / q; k.box('steel', [x - 0.05, floor, z - 0.05], [x + 0.05, y - 0.03, z + 0.05]); }
    };
    /** 有深度的橫式百葉窗 */
    const louver = (x: number, y: number, w: number, h: number, z: number) => {
      k.part(`louver${w}x${h}`, 'louver', () => {
        const n = fine ? Math.round(h / 0.17) : 0;
        return boxes([[0, h / 2, -0.05, w, h, 0.02], ...Array.from({ length: n }, (_, i): [number, number, number, number, number, number] => [0, (h * (i + 0.5)) / n, 0.02, w - 0.04, 0.1, 0.05])]);
      }, x, y, z);
    };
    /** 1 樓雙層矮欄：下方矮牆加上方橫桿，中間鏤空 */
    const lowRail = (x0: number, x1: number, z: number, base: number) => {
      k.wall('tan', x0, x1, base, 0.34, z, 0.18);
      k.box('tan', [x0, 0.74, z - 0.09], [x1, 0.94, z + 0.09]);
    };
    /**
     * 端部樓梯間。s=1 為東北端；e 由外端往內量。
     * c2 到 c1 是梯段與平台，0 到 c2 是通往連廊的走道。
     */
    const stairWing = (s: number, end: number, c2: number, c1: number, rail: number, out: number, sw: number, ld: number, top: number, slab: number, base: number, solid: boolean) => {
      const at = (e: number) => s * (end - e), span = (e0: number, e1: number): [number, number] => [Math.min(at(e0), at(e1)), Math.max(at(e0), at(e1))], yl = F / 2;
      for (const e of [0.25, c2, c1]) columnAt(at(e), out, top, cw, base);
      columnAt(at(0.25), rail - 0.2, top, cw, base);
      columnAt(at(c1), rail - 0.2, top, cw, base);
      const [w0, w1] = span(c2, c1), [n0, n1] = span(0, c2);
      k.wall('white', w0, w1, base, top, rail - 0.1, 0.18);
      eave(...span(-1.1, c1 + 1.15), out - 1.1, rail - 0.8, top, solid ? 'tan' : 'concrete');
      k.box('white', [span(0, c1 + 0.25)[0], top - 0.02, out], [span(0, c1 + 0.25)[1], top + 0.1, rail], 0.84);
      flight(at(c2), -s, 0, rail - 0.25 - sw, rail - 0.25);
      k.box('terrazzo', [at(c1 - 0.1), yl - 0.22, out + 0.1], [at(c1 - ld), yl, rail - 0.2], 0.94);
      flight(at(c2 + 3.3), s, yl, out + 0.1, out + 0.1 + sw);
      k.box('white', [n0, F - slab, out], [n1, F, rail], (_x, y) => (y < F - 0.1 ? 0.78 : 1));
      k.box('white', [n0, F - 0.55, out - 0.1], [n1, F + 0.08, out + 0.1]);
      if (solid) {
        k.box('terrazzo', [span(0, c1)[0], base, out], [span(0, c1)[1], 0, rail], 0.95);
        k.wall('tan', w0 + 0.2, w1 - 0.2, F - 0.05, F + 1.1, out, 0.18);
        k.add('tan', slope([[at(c1 - 0.2), yl - 0.45], [at(c2 + 3.3), yl - 0.45], [at(c2 + 0.2), F - 0.05], [at(c1 - 0.2), F - 0.05]], 0.16).translate(0, 0, out));
        lowRail(w0 + 0.2, w1 - 0.2, out, base);
        k.sideWall('tan', out, rail - 0.2, yl - 0.45, F + 1.1, at(c1), 0.16);
        k.sideWall('tan', out, rail - 0.2, base, 0.34, at(c1), 0.16);
      } else {
        railing(n0 + 0.4, n1 - 0.2, F, out);
        // 沿梯段斜上的欄牆
        k.add('tan', slope([[at(c1 - 0.1), 0], [at(c2), 0], [at(c2), F + 0.95], [at(c2 + 3.3), yl + 0.95], [at(c1 - 0.1), yl + 0.95]], 0.16).translate(0, 0, out));
        k.sideWall('tan', out, rail - 0.2, 0, yl + 0.95, at(c1), 0.16);
      }
      k.add('concrete', slope([[at(c2), F + 0.95], [at(c2 + 3.3), yl + 0.95], [at(c2 + 3.3), yl + 0.2], [at(c2), F + 0.2]], 0.14).translate(0, 0, out + 0.2 + sw));
      arch(...span(c1, c2), top, out);
      arch(...span(c2, 0.25), top, out);
      if (fine) k.part('stairArch', 'white', () => haunch(0.85, 0.34).rotateY(P / 2), at(c1), top, rail - 0.42);
    };
    return { columnAt, arch, railing, window, flight, flightZ, slope, eave, solarRoof, solarBed, louver, lowRail, stairWing, rail };
}

/** 門廊上的三塊樓名字牌 */
export function plates(name: string, x: number, y: number, z: number, scale = 1, ground = '#dccbb0', plate = '#4a4640', ink = '#efe3c4') {
  const map = signTexture(768, 192, name, (g) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, 768, 192);
    [...name].forEach((t, i) => {
      g.fillStyle = plate;
      g.fillRect(100 + i * 212, 24, 144, 144);
      g.fillStyle = ink;
      g.font = signFont(112);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, 172 + i * 212, 100);
    });
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
  m.position.set(x, y, z);
  m.receiveShadow = true;
  m.scale.setScalar(scale);
  m.rotation.y = Math.PI;
  return m;
}
