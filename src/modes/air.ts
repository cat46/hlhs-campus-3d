import * as THREE from 'three';

/** 空中巡禮的一站：眼睛位置與面向 */
export interface AirStop { id: string; name: string; text: string; eye: THREE.Vector3; yaw: number }

/** 飛行速度（公尺／秒）、停留與轉向變暗的秒數 */
const SPEED = 12, STAY = 11, BLINK = 0.35;

/** 頭戴裝置的空中巡禮。轉向只在變暗時發生，飛行中不轉動畫面，並以暗邊縮小視野，減少頭暈 */
export class Air {
  on = false;
  playing = true;
  index = 0;
  readonly at = new THREE.Vector3();
  /** 掛在鏡頭上的暗幕 */ readonly shade: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private from = new THREE.Vector3();
  private phase: 'dim' | 'clear' | 'fly' | 'stay' = 'stay';
  private t = 0;
  private secs = 1;
  private jump = false;
  readonly stops: AirStop[];
  /** 完全變暗時呼叫，把人轉向新的方向 */ private turn: (yaw: number) => void;
  constructor(stops: AirStop[], turn: (yaw: number) => void) {
    this.stops = stops;
    this.turn = turn;
    this.shade = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, fog: false,
      uniforms: { blink: { value: 0 }, edge: { value: 0 } },
      vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 v; uniform float blink, edge; void main() { float a = acos(clamp(-normalize(v).z, -1., 1.)); gl_FragColor = vec4(.05, .07, .08, max(blink, edge * smoothstep(.58, 1., a))); }',
    }));
    this.shade.renderOrder = 999;
    this.shade.frustumCulled = this.shade.visible = false;
  }
  get stop() { return this.stops[this.index]!; }
  get moving() { return this.phase !== 'stay'; }

  start() { this.on = this.playing = true; this.go(0, true); }
  end() { this.on = false; this.set(0, 0); }
  hop(by: number) { this.playing = true; this.go(this.index + by); }
  toggle() { this.playing = !this.playing; this.t = 0; }

  private go(i: number, jump = false) {
    this.index = (i + this.stops.length) % this.stops.length;
    this.jump = jump;
    this.phase = 'dim';
    this.t = 0;
  }
  private set(blink: number, edge: number) {
    const u = this.shade.material.uniforms;
    u.blink!.value = blink;
    u.edge!.value = edge;
    this.shade.visible = blink > 0.01 || edge > 0.01;
  }

  update(dt: number) {
    this.t += dt;
    if (this.phase === 'dim') {
      this.set(Math.min(1, this.t / BLINK), 0);
      if (this.t < BLINK) return;
      if (this.jump) this.at.copy(this.stop.eye);
      this.turn(this.stop.yaw);
      this.phase = 'clear';
      this.t = 0;
    } else if (this.phase === 'clear') {
      this.set(Math.max(0, 1 - this.t / BLINK), 0);
      if (this.t < BLINK) return;
      this.from.copy(this.at);
      this.secs = THREE.MathUtils.clamp(this.from.distanceTo(this.stop.eye) / SPEED, 3, 14);
      this.phase = this.jump ? 'stay' : 'fly';
      this.t = 0;
    } else if (this.phase === 'fly') {
      const t = Math.min(1, this.t / this.secs), k = t * t * (3 - 2 * t);
      this.at.lerpVectors(this.from, this.stop.eye, k);
      // 稍微拱起，避開中間較高的屋頂
      this.at.y += Math.sin(Math.PI * k) * Math.min(9, this.from.distanceTo(this.stop.eye) * 0.12);
      this.set(0, 0.8 * Math.min(1, 4 * t * (1 - t) * 1.6));
      if (t < 1) return;
      this.phase = 'stay';
      this.t = 0;
    } else if (this.playing && this.t > STAY) {
      // 最後一站停下來，不自動重頭開始
      if (this.index === this.stops.length - 1) this.playing = false; else this.go(this.index + 1);
    }
  }
}
