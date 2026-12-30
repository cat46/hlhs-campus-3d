import * as THREE from 'three';
import type { Point, Stop, Tour } from '../data/campus.ts';
import type { OrbitMode } from './orbit.ts';
import type { WalkMode } from './walk.ts';

/** 帶路的步行速度（公尺／秒），以及估算實際步行時間用的速度 */
const PACE = 3, REAL = 1.2;
/** 全程圖的觀看方位，由馬路側往校內看 */
const FROM = -2.28;
const UP = THREE.Object3D.DEFAULT_UP;

interface Host {
  scene: THREE.Scene; orbit: OrbitMode;
  /** 這一站的鏡頭位置與注視點 */ shot: (s: Stop) => { eye: THREE.Vector3; look: THREE.Vector3 };
  /** 陰影範圍 */ focus: (x: number, z: number, radius: number) => void;
  /** 載入步行功能，載入失敗時回傳 undefined */ load: () => Promise<WalkMode | undefined>;
  /** 進入步行畫面 */ enter: () => void;
  walking: () => boolean;
  /** 開始或結束導覽時調整版面 */ layout: (on: boolean) => void;
  /** 小地圖上的路線 */ chart: (path: Point[] | null) => void;
  /** 使用者按下結束 */ leave: () => void;
}

/** 自動巡禮與帶路。巡禮用鳥瞰飛行；路線先看全程，再以步行視角沿紅線前進。使用者一操作畫面就暫停 */
export class Guide {
  tour?: Tour;
  private host: Host;
  private index = 0;
  private playing = false;
  /** 在這一站已停留的秒數 */ private clock = 0;
  private track?: Track;
  /** 沿路線走了多遠 */ private along = 0;
  private moving = false;
  private walk?: WalkMode;
  private box = document.getElementById('guide')!;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(host: Host) {
    this.host = host;
    const on = (id: string, f: () => void) => (document.getElementById(id)!.onclick = f);
    on('prev', () => this.jump(this.moving ? this.index : this.index - 1));
    on('next', () => this.jump(this.index + 1));
    on('play', () => this.toggle());
    on('end', () => host.leave());
    host.orbit.controls.addEventListener('start', () => this.pause());
  }

  async start(tour: Tour) {
    this.stop();
    this.tour = tour;
    this.host.layout(true);
    this.box.hidden = false;
    if (tour.kind === 'tour') { this.playing = true; return this.jump(0); }
    this.index = -1;
    this.show();
    const walk = await this.host.load();
    if (this.tour !== tour) return;
    if (!walk) return this.host.leave();
    this.walk = walk;
    this.track = new Track(walk.trace(tour.path!), tour.stops);
    this.host.scene.add(this.track.group);
    this.host.chart(tour.path!);
    const { centre: c, radius: r } = this.track;
    this.host.focus(c.x, c.z, Math.max(75, r + 25));
    // 由馬路側俯看，兩棟的正面都在畫面內
    // 注視點往鏡頭側移，讓路線落在說明卡上方
    const tall = innerWidth < innerHeight, near = new THREE.Vector3(Math.sin(FROM), 0, Math.cos(FROM)).multiplyScalar(r * 0.2 + 8).add(c);
    this.host.orbit.fly(near, r * (tall ? 4.4 : 2.6) + 38, FROM, 0.95, 2);
    this.show();
  }

  stop() {
    if (!this.tour) return;
    this.tour = undefined;
    this.playing = this.moving = false;
    this.track?.dispose();
    this.track = undefined;
    this.box.hidden = true;
    this.host.chart(null);
    this.host.layout(false);
  }

  pause() { if (this.playing) { this.playing = false; this.show(); } }

  private toggle() {
    if (!this.tour) return;
    if (this.playing) return this.pause();
    if (this.index < 0 || this.over) { this.playing = true; return this.jump(0); }
    this.playing = true;
    this.show();
  }

  /** 停下時微微抬頭看大樓 */
  private get tilt() { return this.moving || this.index === 0 ? 0 : 0.16; }
  private get over() { return !!this.tour && !this.moving && this.index === this.tour.stops.length - 1 && this.clock >= this.stay; }
  /** 停留時間依簡介長短，讓人讀得完 */
  private get stay() { return Math.max(this.tour!.kind === 'tour' ? 9 : 6, 4 + this.tour!.stops[this.index]!.text.length / 7); }

  /** 直接到某一站 */
  private jump(i: number) {
    const tour = this.tour;
    if (!tour || i < 0 || i >= tour.stops.length || (tour.kind === 'route' && !this.track)) return;
    const first = this.index < 0;
    this.index = i;
    this.clock = 0;
    this.moving = false;
    const s = tour.stops[i]!;
    if (tour.kind === 'tour') {
      const { eye, look } = this.host.shot(s);
      // 直式畫面窄，大範圍的場景退遠一點
      if (s.wide && innerWidth < innerHeight) eye.sub(look).multiplyScalar(1.35).add(look);
      this.host.focus(look.x, look.z, s.wide ? 150 : 80);
      this.host.orbit.go(eye, look, 3.2, 22);
    } else {
      if (first) this.playing = true;
      this.along = this.track!.marks[i]!;
      if (!this.host.walking()) this.host.enter();
      this.walk!.carry(this.track!.at(this.along), this.heading(), 1, this.tilt);
      this.track!.near();
    }
    this.show();
  }

  /** 走動時看前方幾公尺，停下時看這一站 */
  private heading() {
    const from = this.track!.at(this.along), face = this.tour!.stops[this.index]!.face;
    const to = !this.moving && face ? new THREE.Vector3(face[0], 0, -face[1]) : this.track!.at(this.along + 5);
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.5) return this.walk!.yaw;
    return Math.atan2(from.x - to.x, from.z - to.z);
  }

  /** 每一格更新，回傳畫面是否有變動 */
  update(dt: number): boolean {
    const tour = this.tour;
    if (!tour || !this.playing || this.index < 0) return false;
    const last = this.index === tour.stops.length - 1;
    if (!this.moving) {
      if (tour.kind === 'route' || !this.host.orbit.flying) this.clock += dt;
      if (this.clock >= this.stay) {
        if (last) { this.playing = false; this.show(); return true; }
        if (tour.kind === 'tour') { this.jump(this.index + 1); return true; }
        this.moving = true;
        this.show();
      }
    }
    if (tour.kind === 'tour') {
      // 停留時緩慢環繞
      if (!this.still && !this.host.orbit.flying) this.host.orbit.drift(dt * 0.013);
    } else {
      if (this.moving) {
        this.along = Math.min(this.along + PACE * dt, this.track!.marks[this.index + 1]!);
        if (this.along >= this.track!.marks[this.index + 1]!) { this.index++; this.moving = false; this.clock = 0; this.show(); }
      }
      this.walk!.carry(this.track!.at(this.along), this.heading(), 1 - Math.exp(-dt * 2.6), this.tilt);
    }
    this.gauge();
    return true;
  }

  private gauge() {
    const t = this.tour!, k = this.moving ? (this.along - this.track!.marks[this.index]!) / (this.track!.marks[this.index + 1]! - this.track!.marks[this.index]!) : this.index < 0 ? 0 : Math.min(1, this.clock / this.stay);
    document.getElementById('gauge')!.style.scale = `${k} 1`;
    if (this.moving) document.getElementById('stopText')!.textContent = `沿紅線走，還有約 ${Math.max(1, Math.round(this.track!.marks[this.index + 1]! - this.along))} 公尺。`;
    return t;
  }

  private show() {
    const t = this.tour, set = (id: string, text: string) => { document.getElementById(id)!.textContent = text; };
    if (!t) return;
    const s = t.stops[this.moving ? this.index + 1 : this.index], n = t.stops.length;
    set('guideName', this.index < 0 ? t.name : `${t.name}　${this.index + (this.moving ? 2 : 1)}／${n}`);
    set('stopName', s ? (this.moving ? `前往${s.name}` : s.name) : t.stops.map((v) => v.name).join(' → '));
    set('stopText', s ? s.text : this.track ? `全程約 ${Math.round(this.track.length / 5) * 5} 公尺，步行約 ${Math.max(1, Math.round(this.track.length / REAL / 60))} 分鐘。` : '路線準備中…');
    const note = document.getElementById('guideNote')!;
    note.textContent = t.note ?? '';
    note.hidden = !t.note || this.index >= 0;
    set('play', this.index < 0 ? '開始走' : this.playing ? '暫停' : this.over ? '從頭再看' : '繼續');
    const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
    button('play').disabled = t.kind === 'route' && !this.track;
    button('prev').hidden = button('next').hidden = this.index < 0;
    button('prev').disabled = !this.moving && this.index === 0;
    button('next').disabled = this.index >= n - 1;
    this.gauge();
  }
}

/** 地面上的紅色路線與各站編號 */
class Track {
  readonly group = new THREE.Group();
  /** 各站在路線上的距離 */ readonly marks: number[];
  readonly length: number;
  readonly centre = new THREE.Vector3();
  readonly radius: number;
  private points: THREE.Vector3[];
  private sums: number[] = [0];
  private signs: THREE.Sprite[] = [];

  constructor(points: THREE.Vector3[], stops: Stop[]) {
    this.points = points;
    for (let i = 1; i < points.length; i++) this.sums.push(this.sums[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
    this.length = this.sums[this.sums.length - 1]!;
    // 路線可能折返，每一站只往前找
    let from = 0;
    this.marks = stops.map(({ at }) => {
      let best = from, d = Infinity;
      for (let i = from; i < points.length; i++) { const l = Math.hypot(points[i]!.x - at![0], points[i]!.z + at![1]); if (l < d - 0.01) { d = l; best = i; } }
      from = best;
      return this.sums[best]!;
    });
    const box = new THREE.Box3().setFromPoints(points);
    box.getCenter(this.centre);
    this.radius = box.getSize(new THREE.Vector3()).length() / 2;
    this.ribbon();
    stops.forEach((_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: badge(String(i + 1)), sizeAttenuation: false, depthTest: false, fog: false, toneMapped: false }));
      s.position.copy(this.at(this.marks[i]!)).y += 3;
      s.scale.setScalar(0.055);
      s.renderOrder = 6;
      this.signs.push(s);
      this.group.add(s);
    });
  }

  at(d: number) {
    let i = 1;
    while (i < this.sums.length - 1 && this.sums[i]! < d) i++;
    const a = this.sums[i - 1]!, b = this.sums[i]!;
    return this.points[i - 1]!.clone().lerp(this.points[i]!, THREE.MathUtils.clamp((d - a) / (b - a || 1), 0, 1));
  }

  /** 步行時編號改為立在現場的大小，並會被建築擋住 */
  near() { for (const s of this.signs) { s.material.sizeAttenuation = s.material.depthTest = true; s.material.needsUpdate = true; s.scale.setScalar(0.9); } }

  private ribbon() {
    const p = this.points, at: number[] = [], uv: number[] = [], index: number[] = [], dir = new THREE.Vector3(), side = new THREE.Vector3();
    p.forEach((v, i) => {
      dir.subVectors(p[Math.min(i + 1, p.length - 1)]!, p[Math.max(i - 1, 0)]!).setY(0).normalize();
      side.crossVectors(dir, UP).multiplyScalar(0.45);
      at.push(v.x - side.x, v.y + 0.05, v.z - side.z, v.x + side.x, v.y + 0.05, v.z + side.z);
      uv.push(0, this.sums[i]! / 1.8, 1, this.sums[i]! / 1.8);
      if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const map = arrows();
    const solid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    // 被樹或屋簷擋住的部分仍淡淡看得到
    const ghost = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#c0392b', side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    ghost.renderOrder = 5;
    this.group.add(solid, ghost);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      const m = o.material as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
      m.map?.dispose();
      m.dispose();
    });
  }
}

function paint(size: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** 紅底白色箭頭，沿前進方向重複 */
function arrows() {
  const t = paint(128, (g) => {
    g.fillStyle = '#b23a27';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#f7f5ef';
    g.lineWidth = 13;
    g.beginPath(); g.moveTo(34, 78); g.lineTo(64, 50); g.lineTo(94, 78); g.stroke();
  });
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
const badge = (text: string) => paint(128, (g) => {
  g.fillStyle = '#b23a27';
  g.strokeStyle = '#f7f5ef';
  g.lineWidth = 9;
  g.beginPath(); g.arc(64, 64, 57, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#f7f5ef';
  g.font = "700 74px 'Noto Sans TC', sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 69);
});
