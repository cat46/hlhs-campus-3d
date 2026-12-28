import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Campus, Point } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { prism, ribbon } from './shapes.ts';

/** 地坪：各層高度錯開至少 4 公分，遠看也不會閃爍 */
export function buildSite({ site }: Campus) {
  const group = new THREE.Group();
  const lay = (color: string, geos: THREE.BufferGeometry[], cast = false) => {
    const m = new THREE.Mesh(mergeGeometries(geos.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }))!, rainable(new THREE.MeshStandardMaterial({ color, roughness: 1 })));
    m.receiveShadow = true;
    m.castShadow = cast;
    group.add(m);
  };
  const slab = (shapes: Point[][], top: number, deep = 0.6) => shapes.map((p) => prism(p, top - deep, top));
  lay('#dcdcd6', [new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2).translate(0, -0.6, 0)]);
  lay('#b9c2b4', slab([site.shoreWoods], -0.3));
  lay('#bfc7ba', slab([site.stadium.ground], -0.2));
  lay('#c9aaa0', slab([site.stadium.track], -0.1));
  lay('#bfc7ba', slab([site.stadium.infield], 0));
  lay('#bfc1c0', site.roads.flatMap((r, i) => ribbon(r.line, r.width, -0.36 + i * 0.02)));
  lay('#e2e1db', slab(site.neighbours, 0.4, 1));
  lay('#e4e1d9', slab([site.campus, site.dorm], 0));
  lay('#cfccc4', site.paths.flatMap((p, i) => ribbon(p.line, p.width, 0.05 + (i % 6) * 0.004)));
  lay('#b3bfab', slab(site.lawns, 0.12, 0.2));
  lay('#cbb5aa', slab(site.courts.map((c) => c.shape), 0.1, 0.2));
  return group;
}
