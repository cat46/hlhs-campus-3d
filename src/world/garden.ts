import * as THREE from 'three';
import type { Building, Garden, Point } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';
import { drape, type Relief } from './terrain.ts';

const mat = (color: string) => rainable(new THREE.MeshStandardMaterial({ color, roughness: 1, vertexColors: true }));

/** 建築周邊的庭院。樹木與花圃位置依照片推估，見 campus.json。 */
export function buildGarden(b: Building, d: { origin: Point; garden: Garden }, relief?: Relief) {
  const k = new Kit({ drive: mat('#a9aaa6'), paver: mat('#c4c5c0'), drain: mat('#8f928f'), grass: mat('#b3bfab'), promenade: mat('#dcdcd8'), ground: mat('#a9b39c'), blue: mat('#7ba3c0'), yellow: mat('#dcc06f'), clay: mat('#c4a096'), line: mat('#e9e8e2'), marble: mat('#dedcd3'), brick: mat('#c3a298'), stone: mat('#b7b3a8'), soil: mat('#a1ad93'), trunk: mat('#8d7f70'), leaf: mat('#93a487'), kerb: mat('#a58b7d') });
  const slab = (m: string, [x0, z0, x1, z1]: readonly [number, number, number, number], y: number, deep = 0.3) => k.box(m, [x0, y - deep, z0], [x1, y, z1]);
  d.garden.surfaces.forEach((s, i) => slab(s.kind, s.rect, 0.1 + i * 0.012, s.kind === 'promenade' ? 0.9 : 0.3));
  // 停車線
  // 標線貼在所在的那層鋪面上
  const paint = ([x0, z0, x1, z1]: readonly [number, number, number, number]) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    return 0.115 + 0.012 * d.garden.surfaces.reduce((top, { rect: r }, i) => (x > r[0] && x < r[2] && z > r[1] && z < r[3] ? i : top), 0);
  };
  for (const r of d.garden.lines) slab('line', r, paint(r), 0.1);
  for (const r of d.garden.blue ?? []) slab('blue', r, paint(r), 0.1);
  for (const r of d.garden.yellow ?? []) slab('yellow', r, paint(r) - 0.007, 0.1);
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
  for (const [x, z, h] of d.garden.palms ?? []) {
    const s = h / 8, turn = x + z;
    k.part('palmTrunk', 'trunk', () => new THREE.CylinderGeometry(0.17, 0.26, 7, 8).translate(0, 3.5, 0), x, 0, z, turn, s);
    for (let i = 0; i < 22; i++) k.part(`frond${i % 2}`, 'leaf', () => {
      // 中段寬、末端下垂的葉片
      const f = new THREE.PlaneGeometry(2.3, 0.62, 5, 2), p = f.getAttribute('position'), lift = i % 2 ? 0.75 : 0.1;
      for (let j = 0; j < p.count; j++) { const t = (p.getX(j) + 1.15) / 2.3, w = Math.sin(Math.PI * (0.12 + 0.8 * t)), v = p.getY(j) * w; p.setXYZ(j, 0.1 + 2 * t, 7 + lift * t * 1.6 - 2.1 * t * t - Math.abs(v) * 0.5, v); }
      f.computeVertexNormals();
      const back = f.clone().toNonIndexed(), q = back.getAttribute('position'), nn = back.getAttribute('normal');
      for (let j = 0; j < q.count; j += 3) { const a = new THREE.Vector3().fromBufferAttribute(q, j), e = new THREE.Vector3().fromBufferAttribute(q, j + 1); q.setXYZ(j, e.x, e.y, e.z); q.setXYZ(j + 1, a.x, a.y, a.z); }
      for (let j = 0; j < nn.count; j++) nn.setXYZ(j, -nn.getX(j), -nn.getY(j), -nn.getZ(j));
      const front = f.toNonIndexed(), out = new THREE.BufferGeometry();
      for (const key of ['position', 'normal']) out.setAttribute(key, new THREE.Float32BufferAttribute([...front.getAttribute(key).array, ...back.getAttribute(key).array], 3));
      return out;
    }, x, 0, z, turn + (i * Math.PI) / 11, s);
  }
  if (relief) {
    // 海側步道很長而且坡度平緩，不必切得很細
    k.reshape((g) => drape(g, relief, undefined, b.detail?.kind === 'deck' ? 0.05 : undefined), relief);
  }
  const g = k.build();
  g.position.set(d.origin[0], 0, -d.origin[1]);
  g.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return g;
}
