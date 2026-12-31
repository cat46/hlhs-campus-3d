import * as THREE from 'three';

/** 空中巡禮的一站：眼睛位置、面向與停留秒數。第一站與最後一站在地面，用來起飛與降落 */
export interface AirStop { id: string; name: string; text: string; eye: THREE.Vector3; yaw: number; stay: number }

/** 平均飛行、升降速度（公尺／秒）與轉向速度（弧度／秒） */
const SPEED = 6, LIFT = 2.2, SPIN = 0.13, BLINK = 0.4;
const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 頭戴裝置的空中巡禮。由地面緩緩升空，沿著繞校園一圈的平滑曲線飛行，邊飛邊慢慢轉向；飛行中以暗邊縮小視野，減少頭暈 */
export class Air {
  on = false;
  playing = true;
  index = 0;
  /** 眼睛的位置與面向 */ readonly at = new THREE.Vector3();
  yaw = 0;
  stops: AirStop[] = [];
  /** 掛在鏡頭上的暗幕 */ readonly shade: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private phase: 'dim' | 'clear' | 'fly' | 'stay' = 'stay';
  private t = 0;
  private secs = 1;
  private swing = 0;
  private yaw0 = 0;
  private leg: THREE.Vector3[] = [];
  private lengths: number[] = [];
  private ring!: THREE.CatmullRomCurve3;
  private begin: () => void;
  private landed: () => void;

  /** begin：第一次變暗、移到起飛點時呼叫；landed：降落完成時呼叫 */
  constructor(stops: AirStop[], begin: () => void, landed: () => void) {
    this.begin = begin;
    this.landed = landed;
    this.load(stops);
    this.shade = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, fog: false,
      uniforms: { blink: { value: 0 }, edge: { value: 0 } },
      vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 v; uniform float blink, edge; void main() { float a = acos(clamp(-normalize(v).z, -1., 1.)); gl_FragColor = vec4(.05, .07, .08, max(blink, edge * smoothstep(.62, 1.05, a))); }',
    }));
    this.shade.renderOrder = 999;
    this.shade.frustumCulled = this.shade.visible = false;
  }
  /** 換一條路線。倒數第二站回到第一個空中站的位置，所以中間各站正好是封閉的一圈 */
  load(stops: AirStop[]) {
    this.stops = stops;
    this.ring = new THREE.CatmullRomCurve3(stops.slice(1, -2).map((s) => s.eye), true, 'centripetal');
  }
  get stop() { return this.stops[this.index]!; }
  get moving() { return this.phase !== 'stay'; }
  /** 介紹站的編號，起飛與返回時為空字串 */
  get count() { const n = this.stops.length - 3; return this.index >= 1 && this.index <= n ? `${this.index} / ${n}` : ''; }

  start() { this.on = this.playing = true; this.index = 0; this.phase = 'dim'; this.t = 0; }
  end() { this.on = false; this.phase = 'stay'; this.set(0, 0); }
  /** 往前或往後還有沒有站可以去 */
  can(by: number) { return by < 0 ? this.index > 1 : this.index < this.stops.length - 1; }
  hop(by: number) {
    if (this.phase === 'dim' || this.phase === 'clear' || !this.can(by)) return;
    this.playing = true;
    this.go(THREE.MathUtils.clamp(this.index + by, 1, this.stops.length - 1));
  }
  toggle() { this.playing = !this.playing; if (this.phase === 'stay') this.t = 0; }

  private go(i: number) {
    const from = this.index, n = this.stops.length - 3, rest = !this.moving, goal = this.stops[i]!;
    this.index = i;
    this.leg = [];
    // 停在相鄰的兩站之間時沿著環狀曲線，途中改變目的地則直接過去
    const a = from - 1, b = i - 1;
    const curved = rest && Math.abs(a - b) === 1 && Math.min(a, b) >= 0 && Math.max(a, b) <= n;
    for (let k = 0; k <= 48; k++) this.leg.push(curved ? this.ring.getPoint(((a + ((b - a) * k) / 48) / n + 1) % 1) : new THREE.Vector3().lerpVectors(this.at, goal.eye, k / 48));
    this.lengths = [0];
    for (let k = 1; k <= 48; k++) this.lengths.push(this.lengths[k - 1]! + this.leg[k]!.distanceTo(this.leg[k - 1]!));
    this.yaw0 = this.yaw;
    this.swing = around(goal.yaw - this.yaw);
    this.secs = Math.max(4, this.lengths[48]! / SPEED, Math.abs(goal.eye.y - this.at.y) / LIFT, Math.abs(this.swing) / SPIN);
    this.phase = 'fly';
    this.t = 0;
  }
  private set(blink: number, edge: number) {
    const u = this.shade.material.uniforms;
    u.blink!.value = blink;
    u.edge!.value = edge;
    this.shade.visible = blink > 0.01 || edge > 0.01;
  }

  update(dt: number) {
    if (this.phase === 'fly' && !this.playing) return this.set(0, 0);
    this.t += dt;
    if (this.phase === 'dim') {
      this.set(Math.min(1, this.t / BLINK), 0);
      if (this.t < BLINK) return;
      this.at.copy(this.stop.eye);
      this.yaw = this.stop.yaw;
      this.begin();
      this.phase = 'clear';
      this.t = 0;
    } else if (this.phase === 'clear') {
      this.set(Math.max(0, 1 - this.t / BLINK), 0);
      if (this.t >= BLINK) { this.phase = 'stay'; this.t = 0; }
    } else if (this.phase === 'fly') {
      const t = Math.min(1, this.t / this.secs), k = t * t * (3 - 2 * t), far = k * this.lengths[48]!;
      let i = 1;
      while (i < 48 && this.lengths[i]! < far) i++;
      const from = this.lengths[i - 1]!, span = this.lengths[i]! - from;
      this.at.lerpVectors(this.leg[i - 1]!, this.leg[i]!, span ? Math.min(1, (far - from) / span) : 1);
      this.yaw = this.yaw0 + this.swing * k;
      this.set(0, 0.7 * Math.min(1, 6 * t * (1 - t)));
      if (t < 1) return;
      this.set(0, 0);
      this.phase = 'stay';
      this.t = 0;
      if (this.index === this.stops.length - 1) this.landed();
    } else if (this.playing && this.t > this.stop.stay && this.index < this.stops.length - 1) this.go(this.index + 1);
  }
}
