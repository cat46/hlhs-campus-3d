import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Campus, Point } from '../data/campus.ts';
import { buildSports } from './sports.ts';
import { rainable } from '../light/rain.ts';
import { offset, prism, ribbon } from './shapes.ts';
import { drape, reach, worldRelief } from './terrain.ts';

/** 地坪：各層高度錯開至少 4 公分，遠看也不會閃爍 */
/** wells 是要在地面挖空的範圍，例如往地下室的樓梯 */
export function buildSite({ site }: Campus, wells: Point[][] = []) {
  const group = new THREE.Group(), relief = worldRelief(site.terrain), around = reach(site.terrain);
  const lay = (color: string, geos: THREE.BufferGeometry[], error?: number) => {
    const m = new THREE.Mesh(mergeGeometries(geos.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return drape(n, relief, around, error); }))!, rainable(new THREE.MeshStandardMaterial({ color, roughness: 1 })));
    m.receiveShadow = true;
    group.add(m);
  };
  const slab = (shapes: Point[][], top: number, deep = 0.6) => shapes.map((p) => prism(p, top - deep, top));
  lay('#dcdcd6', [prism(Array.from({ length: 64 }, (_, i): Point => [1500 * Math.cos((i * Math.PI) / 32), 1500 * Math.sin((i * Math.PI) / 32)]), -0.7, -0.6, [offset(site.campus, -1)])], 0.12);
  lay('#b9c2b4', slab([site.shoreWoods], -0.44), 0.05);
  lay('#aebfab', slab([site.stadium.ground], -0.2));
  lay('#c49a90', slab([site.stadium.track], -0.1));
  // 跑道內側兩端的半圓是紅土色，中間直段才是草地
  lay('#b88c83', slab([site.stadium.infield], -0.04));
  lay('#b3bfab', slab([site.stadium.grass], 0.02));
  lay('#bfc1c0', site.roads.flatMap((r, i) => ribbon(r.line, r.width, -0.36 + i * 0.02)));
  lay('#e2e1db', slab(site.neighbours, 0.4, 1));
  lay('#e4e1d9', [prism(site.campus, -0.6, 0, wells), ...slab([site.dorm, ...site.yards], 0)]);
  lay('#cfccc4', site.paths.flatMap((p, i) => ribbon(p.line, p.width, 0.05 + (i % 6) * 0.004)));
  lay('#b3bfab', slab(site.lawns, 0.12, 0.2));
  lay('#b3bfab', slab(site.courts.filter((c) => c.name === '操場').map((c) => c.shape), 0.1, 0.2));
  // 體育館與仁愛樓之間的擋土牆，蓋住後方的陡坡
  const { wall, origin, heading, drop } = site.terrain, a = THREE.MathUtils.degToRad(heading), at = (x: number, z: number): Point => [origin[0] + x * Math.sin(a) + z * Math.cos(a), origin[1] + x * Math.cos(a) - z * Math.sin(a)], [[x0, z0], [x1, z1]] = wall.line;
  const block = new THREE.Mesh(prism([at(x0, z0), at(x1, z1), at(x1 + wall.width, z1), at(x0 + wall.width, z0)], -drop.value - 0.4, wall.top), rainable(new THREE.MeshStandardMaterial({ color: '#cfccc4', roughness: 1 })));
  block.castShadow = block.receiveShadow = true;
  group.add(block);
  const sports = buildSports(site.sports), [e, n] = site.sports.origin;
  sports.position.y = relief(e, -n);
  group.add(sports);
  return group;
}
