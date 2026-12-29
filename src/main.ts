import * as THREE from 'three';
import './style.css';
import { buildingHeight, floorHeight, placeAt, plinth, loadCampus, type Building, type Point, type Room } from './data/campus.ts';
import { Daylight, WEATHERS, type Weather } from './light/daylight.ts';
import { Rain } from './light/rain.ts';
import { SEASONS, SLOTS, type Season, type Slot } from './light/sun.ts';
import { OrbitMode } from './modes/orbit.ts';
import type { WalkMode } from './modes/walk.ts';
import { Labels } from './ui/labels.ts';
import { Minimap } from './ui/minimap.ts';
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
  const site = buildSite(campus, campus.buildings.flatMap((b) => (b.detail?.kind === 'renai' ? [wellOutline(b, b.detail)] : [])));
  scene.add(buildBackdrop(light.high, light.low, light.cloud), site);
  const relief = worldRelief(campus.site.terrain);
  const models = campus.buildings.map((b) => buildMass(b, ([e, n]) => relief(e, -n)));
  const gardens = campus.buildings.flatMap((b) => (b.detail && 'garden' in b.detail ? [buildGarden(b, b.detail, b.detail.kind === 'gym' || b.detail.kind === 'pool' || b.detail.kind === 'arts' || b.detail.kind === 'complex' || b.detail.kind === 'science' ? localGround(b.detail.origin, b.heading, relief) : undefined)] : []));
  scene.add(...models.map((m) => m.group), ...gardens);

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
    stopWalking();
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
  const home = () => { stopWalking(); selected = undefined; whole = true; band.visible = false; light.focus(0, 0, 330); orbit.home(); };
  const panel = new Panel(campus, choose, home, (b, i) => { stopWalking(); view(b, i); }, (b) => {
    const a = THREE.MathUtils.degToRad(b.heading), far = Math.max(...b.footprint.map((p) => Math.abs((p[0] - b.center[0]) * Math.cos(a) - (p[1] - b.center[1]) * Math.sin(a)))) + 7;
    void startWalking([b.center[0] - Math.cos(a) * far, b.center[1] + Math.sin(a) * far], b.center);
  });
  const labels = new Labels(document.getElementById('labels')!, campus.buildings, choose);
  document.getElementById('home')!.onclick = () => { panel.list(); home(); };

  // 第一人稱步行；程式與碰撞索引第一次使用時才載入
  let walk: WalkMode | undefined, filled = false;
  const walkButton = document.getElementById('walk') as HTMLButtonElement, hint = document.getElementById('hint')!, where = document.getElementById('place')!, mapBox = document.getElementById('map')!;
  const walking = () => !!walk?.on;
  const minimap = new Minimap(mapBox, campus, (p) => {
    if (walking()) { if (!walk!.place(p)) say('這裡不能走，請點校園或田徑場內的空地'); return; }
    whole = false;
    orbit.fly(toWorld(p), 90, orbit.azimuth(), 0.6);
  });
  let quiet = 0;
  const say = (text: string) => { hint.textContent = text; hint.hidden = false; clearTimeout(quiet); quiet = window.setTimeout(() => (hint.hidden = true), 6000); };
  const startWalking = async (from: Point, facing: Point) => {
    walkButton.disabled = true;
    try {
      const { WalkMode } = await import('./modes/walk.ts');
      walk ??= new WalkMode(camera, canvas, document.getElementById('stick')!, campus, relief, [site, ...gardens, ...models.map((m) => (m.group instanceof THREE.LOD ? m.group.levels[0]!.object : m.group))], () => { panel.list(); home(); });
      if (!walk.place(from, facing)) return say('這棟附近沒有可以步行到的空地');
      whole = false;
      band.visible = false;
      if (!walk.on) {
        walk.on = true;
        orbit.pause(true);
        document.body.classList.add('walking');
        walkButton.textContent = '離開步行';
        filled = mobile && !document.body.classList.contains('full');
        if (filled) expand(true);
        say(mobile ? '左下搖桿走動，推到底會加快；拖曳畫面轉向' : 'W A S D 或方向鍵走動，按住 Shift 加快；拖曳畫面轉向，Esc 離開');
      }
      resize();
    } catch (e) {
      console.error(e);
      say('步行功能載入失敗，請檢查網路後再試一次');
    } finally { walkButton.disabled = false; }
  };
  const stopWalking = () => {
    if (!walk?.on) return;
    walk.on = false;
    walk.halt();
    orbit.pause(false);
    document.body.classList.remove('walking');
    walkButton.textContent = '步行';
    hint.hidden = where.hidden = true;
    minimap.open(false);
    if (filled) { filled = false; expand(false); }
    // 從眼前的位置拉高，回到環繞視角
    const ahead = new THREE.Vector3(0, 0, -6).applyQuaternion(camera.quaternion).add(camera.position);
    orbit.go(camera.position.clone(), ahead, 0);
    resize();
  };
  walkButton.onclick = () => {
    if (walking()) { panel.list(); home(); return; }
    // 從校門內側開始，面向校園
    const a = THREE.MathUtils.degToRad(40), [e, n] = campus.gate.at;
    void startWalking([e + Math.cos(a) * 11, n - Math.sin(a) * 11], [e + Math.cos(a) * 60, n - Math.sin(a) * 60]);
  };

  // 點建築；拖曳不算點選
  let down = [0, 0];
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (walking()) return;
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
    camera.fov = walking() ? (w < h ? 72 : 60) : w < h ? 52 : 46;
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
    const real = (now - last) / 1000, dt = Math.min(0.05, real);
    last = now;
    const lit = light.update(dt), moved = walking() ? walk!.update(Math.min(0.2, real)) : orbit.update(dt), raining = rain.tick(dt);
    if (!(dirty || lit || moved || raining)) return;
    dirty = false;
    camera.near = walking() ? 0.15 : THREE.MathUtils.clamp(camera.position.y / 30, 0.15, 2);
    mapBox.hidden = whole;
    if (walking()) {
      const { x, y, z } = walk!.feet, [ax, az, r] = light.area();
      // 陰影範圍跟著人走，離中心一段距離才更新
      if (r !== 60 || Math.hypot(x - ax, z - az) > 25) light.focus(x, z, 60);
      minimap.mark([x, -z], walk!.yaw);
      const text = placeAt(campus, [x, -z], y);
      where.hidden = false;
      if (where.textContent !== text) where.textContent = text;
    } else if (!whole) minimap.mark([orbit.controls.target.x, -orbit.controls.target.z], orbit.azimuth());
    if (!mapBox.hidden && mapBox.dataset.drawn !== 'yes') { mapBox.dataset.drawn = 'yes'; minimap.draw(); }
    camera.updateProjectionMatrix();
    for (const l of lods) l.update(camera);
    const seen = lods.map((l) => l.getCurrentLevel()).join();
    if (seen !== levels) { levels = seen; renderer.shadowMap.needsUpdate = rain.stale = true; }
    rain.survey(renderer, scene, ...light.area());
    if (ao) ao.render(); else renderer.render(scene, camera);
    labels.place(camera, stage.clientWidth, stage.clientHeight, selected?.id, walking());
  };
  requestAnimationFrame(frame);
  document.body.classList.add('ready');
  if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { campusDebug: { walk: () => walk, light, orbit, renderer, night, scene, camera, view: (i: number, id = 'b4') => { const b = campus.buildings.find((x) => x.id === id)!; choose(b); view(b, i); } } });
}

start().catch((e: unknown) => {
  console.error(e);
  document.getElementById('error')!.hidden = false;
});
