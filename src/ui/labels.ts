import * as THREE from 'three';
import { buildingHeight, type Building } from '../data/campus.ts';
import { toWorld } from '../world/shapes.ts';

const RANK = ['b3', 'b4', 'g3', 'b6', 'g1', 'b9', 'b5', 'g4', 'b7', 'b8', 'b1'];

/** 樓名標籤：重要的先放，會重疊的先隱藏；走近時全部收起，避免穿牆 */
export class Labels {
  private items: { el: HTMLButtonElement; at: THREE.Vector3; b: Building; w: number }[];
  constructor(root: HTMLElement, buildings: Building[], pick: (b: Building) => void) {
    const rank = (b: Building) => { const i = RANK.indexOf(b.id); return i < 0 ? 99 : i; };
    this.items = [...buildings].sort((a, b) => rank(a) - rank(b)).map((b) => {
      const el = document.createElement('button');
      el.textContent = b.name;
      el.style.setProperty('--c', b.color);
      el.onclick = () => pick(b);
      root.append(el);
      return { el, b, at: toWorld(b.center, buildingHeight(b) + 3), w: el.offsetWidth };
    });
  }
  place(camera: THREE.Camera, width: number, height: number, selected?: string, off = false) {
    const used: number[][] = [], v = new THREE.Vector3();
    const order = [...this.items].sort((a, b) => Number(b.b.id === selected) - Number(a.b.id === selected));
    for (const it of order) {
      v.copy(it.at).project(camera);
      const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height, w = it.w / 2 + 5;
      const ok = !off && camera.position.y > 22 && v.z < 1 && x > w && x < width - w && y > 20 && y < height - 20 && !used.some(([a, b, c]) => Math.abs(a! - x) < c! + w && Math.abs(b! - y) < 36);
      it.el.style.visibility = ok ? 'visible' : 'hidden';
      if (!ok) continue;
      used.push([x, y, w]);
      it.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      it.el.classList.toggle('on', it.b.id === selected);
    }
  }
}
