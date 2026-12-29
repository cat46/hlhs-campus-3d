import * as THREE from 'three';
import type { Building, ZhongxiaoDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';

const mat = (color: string) => rainable(new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true }));

/** 忠孝樓前庭與中庭。樹木與花圃位置依照片推估，見 campus.json。 */
export function buildGarden(b: Building, d: ZhongxiaoDetail) {
  const k = new Kit({ drive: mat('#a9aaa6'), paver: mat('#c4c5c0'), grass: mat('#b3bfab'), ground: mat('#a9b39c'), line: mat('#e9e8e2'), marble: mat('#dedcd3'), brick: mat('#c3a298'), stone: mat('#b7b3a8'), soil: mat('#a1ad93'), trunk: mat('#8d7f70'), leaf: mat('#93a487'), kerb: mat('#a58b7d') });
  const slab = (m: string, [x0, z0, x1, z1]: readonly [number, number, number, number], y: number, deep = 0.3) => k.box(m, [x0, y - deep, z0], [x1, y, z1]);
  d.garden.surfaces.forEach((s, i) => slab(s.kind, s.rect, 0.1 + i * 0.012));
  // 停車線
  for (const r of d.garden.lines) slab('line', r, 0.235, 0.2);
  for (const [x, z, h] of d.garden.shrubs) k.part('shrub', 'leaf', () => new THREE.IcosahedronGeometry(0.62, 2).scale(1, 0.85, 1).translate(0, 0.42, 0), x, 0.25, z, x + z, h);
  for (const [a, c, e, f] of d.garden.beds) {
    k.box('kerb', [a, 0, c], [e, 0.42, f]);
    k.box('soil', [a + 0.18, 0.3, c + 0.18], [e - 0.18, 0.62, f - 0.18]);
  }
  for (const [x, z, h] of d.garden.trees) {
    const s = h / 8, turn = x * 1.7 + z;
    k.part('trunk', 'trunk', () => new THREE.CylinderGeometry(0.16, 0.34, 4.4, 8).translate(0, 2.2, 0), x, 0, z, turn, s);
    k.part('crown', 'leaf', () => {
      const g = [[0, 6, 0, 2.2], [1.7, 5.2, 0.5, 1.6], [-1.4, 5.4, -0.9, 1.7], [0.2, 5, 1.6, 1.4]].map(([a, y, c, r]) => new THREE.IcosahedronGeometry(r!, 2).translate(a!, y!, c!));
      const kit = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], col: number[] = [];
      for (const q of g) {
        pos.push(...q.getAttribute('position').array);
        nor.push(...q.getAttribute('normal').array);
        for (let i = 0; i < q.getAttribute('position').count; i++) { const v = 0.72 + 0.28 * THREE.MathUtils.smoothstep(q.getAttribute('position').getY(i), 3.6, 7); col.push(v, v, v); }
      }
      kit.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      kit.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      kit.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return kit;
    }, x, 0, z, turn, s);
  }
  const g = k.build();
  g.position.set(d.origin[0], 0, -d.origin[1]);
  g.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return g;
}
