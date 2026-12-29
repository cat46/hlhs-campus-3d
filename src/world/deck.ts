import * as THREE from 'three';
import { type Building, type DeckDetail } from '../data/campus.ts';
import { rainable } from '../light/rain.ts';
import { Kit } from './kit.ts';
import { palette } from './trim.ts';

const flat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.93, vertexColors: true });

/**
 * 觀海平台：仁愛樓海側的長條木棧平台，兩側有欄杆，平台下方為車棚。
 * 區域座標：X 正向為東北（和平樓側），Z 正向為海側。車棚內部沒有照片，只以暗部示意。
 */
export function buildDeck(b: Building, d: DeckDetail) {
  const size = (k: string) => { const f = d.sizes[k]; if (!f) throw new Error(`缺少尺寸 ${k}`); return f.value; };
  const H = size('length') / 2, W = size('width') / 2, y = size('deckHeight'), base = -0.7, wallZ = W + size('gap');
  const materials = { ...palette(b.color), wood: rainable(flat('#b3a89a')), woodDark: rainable(flat('#aaa092')), post: flat('#8f8779') };

  function make(fine: boolean) {
    const k = new Kit(materials);
    // 木板橫鋪，深淺相間才看得出是棧板
    const n = fine ? 200 : 1;
    for (let i = 0; i < n; i++) k.box(i % 2 ? 'woodDark' : 'wood', [-H + (2 * H * i) / n, y - 0.12, -W], [-H + (2 * H * (i + 1)) / n - (fine ? 0.03 : 0), y, W]);
    k.box('beam', [-H, y - 0.4, -W + 0.1], [H, y - 0.13, W - 0.1], 0.9);
    k.box('dark', [-H + 0.2, base, -W + 0.3], [H - 0.2, y - 0.4, W - 0.4], 0.8);
    const m = Math.round((2 * H) / 2.4);
    for (const s of [-1, 1]) {
      const z = s * (W - 0.12);
      for (const h of [0.45, 0.78, 1.08]) k.box('post', [-H, y + h - 0.05, z - 0.05], [H, y + h + 0.03, z + 0.05]);
      for (let i = 0; i <= m; i++) k.part('railPost', 'post', () => new THREE.BoxGeometry(0.14, 1.2, 0.14).translate(0, 0.6, 0), -H + (2 * H * i) / m, y - 0.05, z);
    }
    for (let i = 0; i <= m / 2; i++) k.part('leg', 'post', () => new THREE.BoxGeometry(0.22, y - base - 0.3, 0.22).translate(0, (y - base - 0.3) / 2, 0), -H + (2 * H * i) / Math.floor(m / 2), base, W - 0.15);
    // 平台與人行道之間的波浪矮牆
    const seg = fine ? 80 : 20, L = H + 6, crest = (x: number) => 0.62 + 0.22 * Math.sin(x * 0.85) + 0.1 * Math.sin(x * 0.4 + 1), pts = Array.from({ length: seg + 1 }, (_, i) => -L + (2 * L * i) / seg);
    k.add('white', new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-L, base), new THREE.Vector2(L, base), ...[...pts].reverse().map((x) => new THREE.Vector2(x, crest(x)))]), { depth: 0.3, bevelEnabled: false }).translate(0, 0, wallZ - 0.15));
    return k.build(b.id);
  }

  const lod = new THREE.LOD(), far = make(false);
  lod.addLevel(make(true), 0);
  lod.addLevel(far, 150, 0.08);
  lod.position.set(d.origin[0], 0, -d.origin[1]);
  lod.rotation.y = Math.PI / 2 - THREE.MathUtils.degToRad(b.heading);
  return { lod, far };
}
