import * as THREE from 'three';
import './style.css';
import { buildingHeight, floorHeight, plinth, loadCampus, type Building, type Room } from './data/campus.ts';
import { Daylight, WEATHERS, type Weather } from './light/daylight.ts';
import { Rain } from './light/rain.ts';
import { SEASONS, SLOTS, type Season, type Slot } from './light/sun.ts';
import { OrbitMode } from './modes/orbit.ts';
import { Labels } from './ui/labels.ts';
import { Panel } from './ui/panel.ts';
import { buildBackdrop } from './world/backdrop.ts';
import { buildGarden } from './world/garden.ts';
import { buildMass } from './world/buildings.ts';
import { offset, prism, toWorld } from './world/shapes.ts';
import { wellOutline } from './world/renai.ts';
import { describe, fromHistory, HISTORY_FROM, loadHistory, loadWeather, parseDay, seasonOf, type WeatherFile } from './data/weather.ts';
import { buildSite } from './world/site.ts';
import { localGround, worldRelief } from './world/terrain.ts';

async function start() {
  const campus = await loadCampus();
  const stage = document.getElementById('stage')!, canvas = document.getElementById('view') as HTMLCanvasElement;
  const mobile = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 2, 5000);
  scene.fog = new THREE.Fog('#ffffff', 420, 1500);
  const light = new Daylight(renderer, scene, campus.meta.location, 330, mobile);
  scene.add(buildBackdrop(light.high, light.low, light.cloud), buildSite(campus, campus.buildings.flatMap((b) => (b.detail?.kind === 'renai' ? [wellOutline(b, b.detail)] : []))));
  const relief = worldRelief(campus.site.terrain);
  const models = campus.buildings.map((b) => buildMass(b, ([e, n]) => relief(e, -n)));
  scene.add(...models.map((m) => m.group), ...campus.buildings.flatMap((b) => (b.detail && 'garden' in b.detail ? [buildGarden(b, b.detail, b.detail.kind === 'gym' || b.detail.kind === 'pool' || b.detail.kind === 'arts' || b.detail.kind === 'complex' || b.detail.kind === 'science' ? localGround(b.detail.origin, b.heading, relief) : undefined)] : [])));

  const rain = new Rain(mobile);
  scene.add(rain.mesh);

  // 選取樓層的標示帶
  const band = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#c8452f', transparent: true, opacity: 0.78 }));
  band.visible = false;
  scene.add(band);

  let dirty = true, selected: Building | undefined;
  addEventListener('signs', () => (dirty = true));
  const orbit = new OrbitMode(camera, canvas, () => (dirty = true));
  let whole = true; // 停在全校鳥瞰，尚未移動視角
  const choose = (b: Building, room?: Room) => {
    selected = b;
    whole = false;
    document.getElementById('sky')!.setAttribute('aria-expanded', 'false');
    panel.show(b, room);
    // 觀海平台底下的車棚高度不明，不畫樓層標示帶
    band.visible = !!room && room.floor > 0 && b.detail?.kind !== 'deck';
    if (band.visible && room) {
      const h = floorHeight(b), up = plinth(b);
      band.geometry.dispose();
      band.geometry = prism(offset(b.footprint, 0.35), up + (room.floor - 1) * h + 0.2, up + room.floor * h - 0.2);
    }
    const size = Math.max(...b.footprint.map((p) => Math.hypot(p[0] - b.center[0], p[1] - b.center[1])));
    light.focus(b.center[0], -b.center[1], 75);
    const spot = b.detail?.views.findIndex((v) => !!room && v.room === room.name) ?? -1;
    if (spot >= 0) return view(b, spot);
    if (b.detail && !room) return view(b, 1);
    orbit.fly(toWorld(b.center, buildingHeight(b) / 2), size * (camera.aspect < 0.9 ? 5.2 : 3.4) + 30, orbit.azimuth(), 0.55);
  };
  const view = (b: Building, index: number) => {
    const g = models.find((m) => m.building === b)!.group, v = b.detail!.views[index]!;
    g.updateMatrixWorld();
    orbit.go(g.localToWorld(new THREE.Vector3(v.eye[0], v.eye[2], v.eye[1])), g.localToWorld(new THREE.Vector3(v.look[0], v.look[2], v.look[1])));
  };
  const home = () => { selected = undefined; whole = true; band.visible = false; light.focus(0, 0, 330); orbit.home(); };
  const panel = new Panel(campus, choose, home, (b, i) => view(b, i));
  const labels = new Labels(document.getElementById('labels')!, campus.buildings, choose);
  document.getElementById('home')!.onclick = () => { panel.list(); home(); };

  // 點建築；拖曳不算點選
  let down = [0, 0];
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - down[0]!, e.clientY - down[1]!) > 6) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const hit = ray.intersectObjects(models.map((m) => m.body), true)[0];
    const b = campus.buildings.find((x) => x.id === hit?.object.userData.id);
    if (b) choose(b);
  });

  // 季節與時段
  const paints: (() => void)[] = [];
  const segment = <T extends string>(id: string, values: T[], current: () => T, set: (v: T) => void) => {
    const root = document.getElementById(id)!;
    const paint = () => root.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === current())));
    root.append(...values.map((v) => { const b = document.createElement('button'); b.textContent = v; b.onclick = () => { set(v); for (const p of paints) p(); }; return b; }));
    paints.push(paint);
    paint();
  };
  const picker = document.getElementById('date') as HTMLInputElement, report = document.getElementById('report')!;
  let forecast: WeatherFile = { station: '', updated: null, days: {} };
  /** 氣象署資料優先，沒有才用當年的推算資料；兩者都沒有時保留使用者選的天氣 */
  const applyDay = async () => {
    const date = picker.value, slot = light.slot, day = parseDay(date);
    light.day = day;
    if (day) light.season = seasonOf(day);
    else report.hidden = true;
    light.set(light.season, slot);
    for (const p of paints) p();
    if (!day) return;
    let m = forecast.days[date]?.[slot] ?? null;
    if (!m && day[0] >= HISTORY_FROM && day[0] <= new Date().getFullYear()) {
      const past = await loadHistory(day[0]);
      if (picker.value !== date || light.slot !== slot) return;
      m = past && fromHistory(past, day, slot);
    }
    report.hidden = false;
    report.textContent = describe(forecast, m);
    if (m?.weather) light.setWeather(m.weather);
    else if (m && light.weather === '下雨') light.setWeather('陰天');
    for (const p of paints) p();
  };
  picker.onchange = () => void applyDay();
  void loadWeather().then((f) => {
    forecast = f;
    if (picker.value) void applyDay();
  });

  const night = () => document.body.classList.toggle('night', light.slot === '夜晚');
  segment<Season>('season', Object.keys(SEASONS) as Season[], () => light.season, (v) => { picker.value = ''; light.season = v; void applyDay(); });
  segment<Slot>('slot', SLOTS, () => light.slot, (v) => { light.slot = v; void applyDay(); night(); });

  segment<Weather>('weather', [...WEATHERS], () => light.weather, (v) => light.setWeather(v));

  // 手機把光線與天氣收成一顆按鈕，平常只顯示目前狀態
  const sky = document.getElementById('sky')!, fold = (open: boolean) => sky.setAttribute('aria-expanded', String(open));
  const brief = () => { const d = parseDay(picker.value); sky.textContent = [d ? `${d[1]}/${d[2]}` : light.season, light.slot, light.weather].join('・'); };
  paints.push(brief);
  brief();
  sky.onclick = () => fold(sky.getAttribute('aria-expanded') !== 'true');
  canvas.addEventListener('pointerdown', () => { fold(false); whole = false; });
  canvas.addEventListener('wheel', () => (whole = false), { passive: true });

  // 全螢幕：收起清單讓 3D 佔滿；瀏覽器允許時連網址列一起隱藏（iPhone 多半不允許）
  const full = document.getElementById('full')!, root = document.documentElement;
  const expand = (on: boolean) => { document.body.classList.toggle('full', on); full.textContent = on ? '離開全螢幕' : '全螢幕'; fold(false); };
  full.onclick = () => {
    const on = !document.body.classList.contains('full');
    expand(on);
    if (on) void root.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { /* 不允許時仍以整頁顯示 */ });
    else if (document.fullscreenElement) void document.exitFullscreen();
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) expand(false); });

  let ao: ReturnType<typeof import('./light/ao.ts').createAO> | undefined;
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 52 : 46;
    camera.updateProjectionMatrix();
    ao?.size(w, h, renderer.getPixelRatio());
    // 轉向或切換全螢幕後，全校鳥瞰要重新取景
    if (whole) orbit.home(0);
    dirty = true;
  };
  new ResizeObserver(resize).observe(stage);
  resize();
  orbit.home(0);

  if (!mobile) void import('./light/ao.ts').then((m) => { ao = m.createAO(renderer, scene, camera); resize(); });

  // 細部等級改變時，陰影也要跟著重算
  const lods = models.map((m) => m.group).filter((g): g is THREE.LOD => g instanceof THREE.LOD);
  // 直式手機的全校鳥瞰較遠，最簡化的量體只用在更遠處
  for (const l of lods) l.levels[l.levels.length - 1]!.distance = 560;
  let levels = '';

  // 畫面沒有變化就不重畫，手機較省電
  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const lit = light.update(dt), moved = orbit.update(dt), raining = rain.tick(dt);
    if (!(dirty || lit || moved || raining)) return;
    dirty = false;
    camera.near = THREE.MathUtils.clamp(camera.position.y / 30, 0.15, 2);
    camera.updateProjectionMatrix();
    for (const l of lods) l.update(camera);
    const seen = lods.map((l) => l.getCurrentLevel()).join();
    if (seen !== levels) { levels = seen; renderer.shadowMap.needsUpdate = rain.stale = true; }
    rain.survey(renderer, scene, ...light.area());
    if (ao) ao.render(); else renderer.render(scene, camera);
    labels.place(camera, stage.clientWidth, stage.clientHeight, selected?.id);
  };
  requestAnimationFrame(frame);
  document.body.classList.add('ready');
  if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { campusDebug: { light, orbit, renderer, night, scene, camera, view: (i: number, id = 'b4') => { const b = campus.buildings.find((x) => x.id === id)!; choose(b); view(b, i); } } });
}

start().catch((e: unknown) => {
  console.error(e);
  document.getElementById('error')!.hidden = false;
});
