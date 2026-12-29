import * as THREE from 'three';
import { wetness } from './rain.ts';
import { SEASONS, slotHour, sunPosition, taiwanTime, type Season, type Slot } from './sun.ts';

interface Look { sun: string; sunPower: number; sky: string; ground: string; skyPower: number; high: string; low: string }
const LOOKS: Record<Slot, Look> = {
  早晨: { sun: '#fff0dc', sunPower: 2.2, sky: '#e6edf6', ground: '#dcdad5', skyPower: 2.6, high: '#b9ccd6', low: '#efefec' },
  正午: { sun: '#fff8ea', sunPower: 1.8, sky: '#e6eef4', ground: '#dedad2', skyPower: 2.35, high: '#9dbdcb', low: '#e9eeec' },
  黃昏: { sun: '#ffc08c', sunPower: 2.9, sky: '#d9d6e6', ground: '#cdc3be', skyPower: 2.4, high: '#97a5bb', low: '#f1dccb' },
  夜晚: { sun: '#a9bfe6', sunPower: 0.9, sky: '#8598b8', ground: '#545d70', skyPower: 1.7, high: '#1f2b3d', low: '#53647b' },
};
const TINT: Record<Season, string> = { 春: '#fbfdf9', 夏: '#ffffff', 秋: '#fffaf2', 冬: '#f3f7fc' };

export const WEATHERS = ['晴天', '陰天', '下雨'] as const;
export type Weather = (typeof WEATHERS)[number];
/** sun、sky 為光量倍率；grey 是褪色程度；fog 為起霧與看不見的距離（公尺） */
const AIR: Record<Weather, { sun: number; sky: number; grey: number; dim: number; cloud: number; wet: number; fog: [number, number] }> = {
  晴天: { sun: 1, sky: 1, grey: 0, dim: 1, cloud: 0, wet: 0, fog: [420, 1500] },
  陰天: { sun: 0.14, sky: 1.12, grey: 0.75, dim: 0.9, cloud: 0.8, wet: 0, fog: [260, 1150] },
  下雨: { sun: 0.03, sky: 1.18, grey: 0.85, dim: 0.78, cloud: 1, wet: 1, fog: [90, 720] },
};

interface State { alt: number; az: number; look: Record<'sun' | 'sky' | 'ground' | 'high' | 'low', THREE.Color>; sunPower: number; skyPower: number; cloud: number; wet: number; near: number; far: number }

/** 太陽、天空環境光與霧。切換時平滑過渡；陰影只在光線改變時重算。 */
export class Daylight {
  readonly sun = new THREE.DirectionalLight();
  readonly sky = new THREE.HemisphereLight();
  readonly high = new THREE.Color();
  readonly low = new THREE.Color();
  season: Season = '春';
  slot: Slot = '早晨';
  weather: Weather = '晴天';
  /** 指定日期時，太陽依當天計算；否則用該季的代表日 */
  day: [year: number, month: number, day: number] | null = null;
  readonly cloud = { value: 0 };
  private now: State;
  private from: State;
  private to: State;
  private t = 1;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private at: { lat: number; lon: number }, radius: number, mobile: boolean) {
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.setScalar(mobile ? 2048 : 4096);
    Object.assign(s.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 10, far: radius * 4 });
    // 偏移量隨每格陰影大小調整，避免條紋，也不讓陰影脫離牆腳
    const texel = (radius * 2) / s.shadow.mapSize.x;
    s.shadow.normalBias = texel * 2.4;
    s.shadow.bias = -0.0002;
    this.radius = this.full = radius;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    scene.add(s, s.target, this.sky);
    this.now = this.state();
    this.from = this.to = this.now;
    this.apply(this.now);
  }
  private radius: number;
  private full: number;

  /** 目前照明範圍：中心 x、z 與半徑 */
  area(): [number, number, number] { const p = this.sun.target.position; return [p.x, p.z, this.radius]; }

  /** 近看時把陰影範圍縮到附近，欄杆與窗框才有清楚的影子 */
  focus(x: number, z: number, radius: number) {
    const s = this.sun, half = Math.min(radius, this.full);
    if (s.target.position.x === x && s.target.position.z === z && this.radius === half) return;
    this.radius = half;
    s.target.position.set(x, 0, z);
    s.target.updateMatrixWorld();
    Object.assign(s.shadow.camera, { left: -half, right: half, top: half, bottom: -half, far: half * 4 });
    s.shadow.camera.updateProjectionMatrix();
    s.shadow.normalBias = ((half * 2) / s.shadow.mapSize.x) * 2.4;
    this.apply(this.now);
  }

  private state(): State {
    const { lat, lon } = this.at, [year, m, d] = this.day ?? [new Date().getFullYear(), ...SEASONS[this.season]];
    const pos = sunPosition(taiwanTime(year, m, d, slotHour([m, d], this.slot, lat, lon, year)), lat, lon);
    const k = LOOKS[this.slot], air = AIR[this.weather], tint = new THREE.Color(TINT[this.season]);
    const c = (v: string, dim = 1) => {
      const x = new THREE.Color(v).multiply(tint), y = x.r * 0.3 + x.g * 0.59 + x.b * 0.11;
      return x.lerp(new THREE.Color(y * 0.97, y, y * 1.03), air.grey).multiplyScalar(dim);
    };
    // 夜晚改用固定的月光方向，太陽已在地平線下
    const night = this.slot === '夜晚';
    return {
      alt: night ? 0.9 : pos.altitude, az: night ? 2.4 : pos.azimuth, sunPower: k.sunPower * air.sun, skyPower: k.skyPower * air.sky,
      cloud: air.cloud, wet: air.wet, near: air.fog[0], far: air.fog[1],
      look: { sun: c(k.sun), sky: c(k.sky), ground: c(k.ground), high: c(k.high, air.dim), low: c(k.low, air.dim) },
    };
  }

  setWeather(weather: Weather, instant = false) {
    this.weather = weather;
    this.set(this.season, this.slot, instant);
  }

  set(season: Season, slot: Slot, instant = false) {
    this.season = season;
    this.slot = slot;
    this.from = this.now;
    this.to = this.state();
    this.t = instant ? 1 : 0;
    if (instant) this.apply((this.now = this.to));
  }

  /** 回傳是否仍在變化 */
  update(dt: number): boolean {
    if (this.t >= 1) return false;
    this.t = Math.min(1, this.t + dt / 1.4);
    const k = this.t * this.t * (3 - 2 * this.t), a = this.from, b = this.to, mix = THREE.MathUtils.lerp;
    const turn = Math.atan2(Math.sin(b.az - a.az), Math.cos(b.az - a.az));
    const color = (n: keyof State['look']) => a.look[n].clone().lerp(b.look[n], k);
    this.now = {
      alt: mix(a.alt, b.alt, k), az: a.az + turn * k, sunPower: mix(a.sunPower, b.sunPower, k), skyPower: mix(a.skyPower, b.skyPower, k),
      cloud: mix(a.cloud, b.cloud, k), wet: mix(a.wet, b.wet, k), near: mix(a.near, b.near, k), far: mix(a.far, b.far, k),
      look: { sun: color('sun'), sky: color('sky'), ground: color('ground'), high: color('high'), low: color('low') },
    };
    this.apply(this.now);
    return true;
  }

  private apply(s: State) {
    const d = this.radius * 2, h = Math.cos(s.alt) * d;
    const c = this.sun.target.position;
    this.sun.position.set(c.x + Math.sin(s.az) * h, Math.sin(s.alt) * d, c.z - Math.cos(s.az) * h);
    this.sun.color.copy(s.look.sun);
    this.sun.intensity = s.sunPower;
    this.sky.color.copy(s.look.sky);
    this.sky.groundColor.copy(s.look.ground);
    this.sky.intensity = s.skyPower;
    this.high.copy(s.look.high);
    this.low.copy(s.look.low);
    this.cloud.value = s.cloud;
    wetness.wet.value = s.wet;
    wetness.skyLow.value.copy(s.look.low);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(s.look.low);
    fog.near = s.near;
    fog.far = s.far;
    this.renderer.shadowMap.needsUpdate = true;
  }
}
