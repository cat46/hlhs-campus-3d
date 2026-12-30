import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildingHeight, floorHeight, type Building, type Point } from '../data/campus.ts';
import { offset, prism } from './shapes.ts';
import { buildAnnex } from './annex.ts';
import { buildArts } from './arts.ts';
import { buildComplex } from './complex.ts';
import { buildDorm } from './dorm.ts';
import { buildGatehouse } from './gatehouse.ts';
import { buildGym } from './gym.ts';
import { buildHeping } from './heping.ts';
import { buildHouse } from './house.ts';
import { buildLibrary } from './library.ts';
import { buildOldLibrary } from './oldlibrary.ts';
import { buildDeck } from './deck.ts';
import { buildPool } from './pool.ts';
import { buildRenai } from './renai.ts';
import { buildScience } from './science.ts';
import { buildXinyi } from './xinyi.ts';
import { buildZhongxiao } from './zhongxiao.ts';

const wall = new THREE.MeshStandardMaterial({ color: '#efede8', roughness: 0.92 });
const roof = new THREE.MeshStandardMaterial({ color: '#dddad2', roughness: 1 });
const seam = new THREE.MeshStandardMaterial({ color: '#b9b7b1', roughness: 1 });

export interface BuildingModel { building: Building; group: THREE.Object3D; body: THREE.Object3D }

/**
 * 量體模型：只用已知的輪廓與樓層數，樓層間留一道淺縫。
 * 走廊、欄杆、窗框與樓梯要等立面照片與尺寸，不在這裡編造。
 */
export function buildMass(b: Building, ground: (p: Point) => number = () => 0): BuildingModel {
  if (b.detail) { const d = b.detail, { lod, far } = d.kind === 'house' ? buildHouse(b, d) : d.kind === 'dorm' ? buildDorm(b, d) : d.kind === 'annex' ? buildAnnex(b, d) : d.kind === 'pool' ? buildPool(b, d) : d.kind === 'deck' ? buildDeck(b, d) : d.kind === 'gatehouse' ? buildGatehouse(b, d) : d.kind === 'gym' ? buildGym(b, d) : d.kind === 'arts' ? buildArts(b, d) : d.kind === 'renai' ? buildRenai(b, d) : d.kind === 'heping' ? buildHeping(b, d) : d.kind === 'xinyi' ? buildXinyi(b, d) : d.kind === 'oldlibrary' ? buildOldLibrary(b, d) : d.kind === 'library' ? buildLibrary(b, d) : d.kind === 'science' ? buildScience(b, d) : d.kind === 'complex' ? buildComplex(b, d) : buildZhongxiao(b, d); return { building: b, group: lod, body: far }; }
  const group = new THREE.Group(), h = floorHeight(b), top = buildingHeight(b), gap = 0.18;
  const inner = offset(b.footprint, -0.14);
  const slabs = Array.from({ length: b.floors.value }, (_, i) => prism(b.footprint, i * h + (i ? gap / 2 : 0), (i + 1) * h - gap / 2));
  // 牆腳延伸到最低的地面
  const sunk = Math.min(...b.footprint.map(ground));
  if (sunk < -0.05) slabs.push(prism(b.footprint, sunk - 0.3, -gap / 2));
  const body = new THREE.Mesh(mergeGeometries(slabs)!, wall);
  const core = new THREE.Mesh(prism(inner, sunk, top - gap), seam);
  const accent = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.9 });
  const cap = new THREE.Mesh(prism(offset(b.footprint, 0.25), top - gap / 2, top + 0.55), accent);
  // 代表色只出現在女兒牆，屋面維持淺色
  const deck = new THREE.Mesh(prism(offset(b.footprint, -0.55), top, top + 0.6), roof);
  for (const m of [body, core, cap, deck]) { m.castShadow = m.receiveShadow = true; m.userData.id = b.id; group.add(m); }
  return { building: b, group, body };
}
