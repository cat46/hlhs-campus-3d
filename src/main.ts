import * as THREE from 'three';
import './style.css';
import { buildingHeight, floorHeight, placeAt, plinth, loadCampus, type Building, type Detail, type Room } from './data/campus.ts';
import { Daylight, WEATHERS, type Weather } from './light/daylight.ts';
import { Rain } from './light/rain.ts';
import { SEASONS, SLOTS, type Season, type Slot } from './light/sun.ts';
import { Guide } from './modes/guide.ts';
import { Sharer, Viewer } from './modes/share.ts';
import { readCode, showCode, type Pose } from './data/pose.ts';
import type { AirStop } from './modes/air.ts';
import type { Route } from './modes/vr.ts';
import { OrbitMode } from './modes/orbit.ts';
import type { WalkMode } from './modes/walk.ts';
import { Labels } from './ui/labels.ts';
import { Minimap } from './ui/minimap.ts';
import { Panel } from './ui/panel.ts';
import { buildBackdrop } from './world/backdrop.ts';
import { buildGarden } from './world/garden.ts';
import { buildMass } from './world/buildings.ts';
import { offset, prism, toWorld } from './world/shapes.ts';
import { laneOutline } from './world/deck.ts';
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
  const site = buildSite(campus, campus.buildings.flatMap((b) => (b.detail?.kind === 'renai' ? [wellOutline(b, b.detail)] : b.detail?.kind === 'deck' ? [laneOutline(b, b.detail)] : [])));
  scene.add(buildBackdrop(light.high, light.low, light.cloud), site);
  const relief = worldRelief(campus.site.terrain);
  const models = campus.buildings.map((b) => buildMass(b, ([e, n]) => relief(e, -n)));
  const gardens = campus.buildings.flatMap((b) => (b.detail && 'garden' in b.detail && b.detail.garden ? [buildGarden(b, { origin: b.detail.origin, garden: b.detail.garden }, b.detail.kind === 'gym' || b.detail.kind === 'pool' || b.detail.kind === 'arts' || b.detail.kind === 'complex' || b.detail.kind === 'science' ? localGround(b.detail.origin, b.heading, relief) : undefined)] : []));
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
    guide.stop();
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
  const spotOf = (b: Building, v: Detail['views'][number]) => {
    const g = models.find((m) => m.building === b)!.group;
    g.updateMatrixWorld();
    return { eye: g.localToWorld(new THREE.Vector3(v.eye[0], v.eye[2], v.eye[1])), look: g.localToWorld(new THREE.Vector3(v.look[0], v.look[2], v.look[1])) };
  };
  const view = (b: Building, index: number) => { const { eye, look } = spotOf(b, b.detail!.views[index]!); orbit.go(eye, look); };
  const home = () => { guide.stop(); stopWalking(); selected = undefined; whole = true; band.visible = false; light.focus(0, 0, 330); orbit.home(); };
  const panel = new Panel(campus, choose, home, (b, i) => { guide.stop(); stopWalking(); view(b, i); }, (b) => void startWalking((w) => w.visit(b)));
  const labels = new Labels(document.getElementById('labels')!, campus.buildings, choose);
  document.getElementById('home')!.onclick = () => { panel.list(); home(); };

  // 第一人稱步行；程式與碰撞索引第一次使用時才載入
  let walk: WalkMode | undefined, filled = false;
  const walkButton = document.getElementById('walk') as HTMLButtonElement, hint = document.getElementById('hint')!, where = document.getElementById('place')!, mapBox = document.getElementById('map')!;
  const walking = () => !!walk?.on;
  const minimap = new Minimap(mapBox, campus, (p) => {
    if (viewer.on) return;
    if (walking()) { if (!walk!.place(p)) say('這裡不能走，請點校園或田徑場內的空地'); return; }
    whole = false;
    orbit.fly(toWorld(p), 90, orbit.azimuth(), 0.6);
  });
  let quiet = 0;
  const say = (text: string) => { hint.textContent = text; hint.hidden = false; clearTimeout(quiet); quiet = window.setTimeout(() => (hint.hidden = true), 6000); };
  const loadWalk = async () => {
    const { WalkMode } = await import('./modes/walk.ts');
    return (walk ??= new WalkMode(camera, canvas, document.getElementById('stick')!, campus, relief, [site, ...gardens, ...models.map((m) => (m.group instanceof THREE.LOD ? m.group.levels[0]!.object : m.group))], () => { panel.list(); home(); }));
  };
  const startWalking = async (start: (w: WalkMode) => boolean) => {
    walkButton.disabled = true;
    try {
      const walk = await loadWalk();
      if (!start(walk)) return say('這棟附近沒有可以步行到的空地');
      enterWalking();
    } catch (e) {
      console.error(e);
      say('步行功能載入失敗，請檢查網路後再試一次');
    } finally { walkButton.disabled = false; }
  };
  const enterWalking = () => {
    stopWatching();
    whole = false;
    band.visible = false;
    if (walk && !walk.on) {
      walk.on = true;
      orbit.pause(true);
      document.body.classList.add('walking');
      walkButton.textContent = '離開步行';
      filled = mobile && !document.body.classList.contains('full');
      if (filled) expand(true);
      say(mobile ? '左下搖桿走動，推到底會加快；拖曳畫面轉向' : 'W A S D 或方向鍵走動，按住 Shift 加快；拖曳畫面轉向，Esc 離開');
    }
    resize();
  };
  const stopWalking = () => { stopWatching(); stopWalkingOnly(); };
  const stopWalkingOnly = () => {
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
  /** 從校門內側開始，面向校園 */
  const atGate = (w: WalkMode) => {
    const a = THREE.MathUtils.degToRad(40), [e, n] = campus.gate.at;
    return w.place([e + Math.cos(a) * 11, n - Math.sin(a) * 11], [e + Math.cos(a) * 60, n - Math.sin(a) * 60]);
  };
  /** 陰影範圍跟著人走，離中心一段距離才更新 */
  const follow = (x: number, z: number) => { const [ax, az, r] = light.area(); if (r !== 60 || Math.hypot(x - ax, z - az) > 25) light.focus(x, z, 60); };
  walkButton.onclick = () => {
    if (walking()) { panel.list(); home(); return; }
    void startWalking(atGate);
  };

  // 自動巡禮與三條路線
  let widened = false;
  const guide = new Guide({
    scene, orbit, walking, load: () => loadWalk().catch((e: unknown) => { console.error(e); say('路線載入失敗，請檢查網路後再試一次'); return undefined; }),
    shot: (s) => {
      const at = (p: [number, number, number]) => new THREE.Vector3(p[0], p[2], -p[1]);
      if (!s.view) return { eye: at(s.eye!), look: at(s.look!) };
      const b = campus.buildings.find((x) => x.id === s.view![0])!;
      return spotOf(b, b.detail!.views.find((v) => v.name === s.view![1])!);
    },
    focus: (x, z, r) => light.focus(x, z, r),
    enter: () => enterWalking(),
    layout: (on) => {
      document.body.classList.toggle('guiding', on);
      document.querySelectorAll('#tours button').forEach((b) => b.setAttribute('aria-pressed', String(on && b.textContent === guide.tour?.name)));
      if (on) { widened = mobile && !document.body.classList.contains('full'); if (widened) expand(true); }
      else if (widened) { widened = false; expand(false); }
      dirty = true;
    },
    chart: (p) => minimap.chart(p),
    leave: () => { panel.list(); home(); },
  });
  document.getElementById('tours')!.append(...campus.tours.map((t) => {
    const b = document.createElement('button');
    b.textContent = t.name;
    b.onclick = () => { stopWalking(); selected = undefined; band.visible = whole = false; void guide.start(t); };
    return b;
  }));
  canvas.addEventListener('pointerdown', () => guide.pause());
  canvas.addEventListener('wheel', () => guide.pause(), { passive: true });
  addEventListener('keydown', (e) => { if (guide.tour && walking() && /^(Key[WASD]|Arrow)/.test(e.code)) guide.pause(); });

  // 同步觀看：另一台裝置輸入代碼，跟著看同樣的地方
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const bar = el('syncBar'), box = el<HTMLDialogElement>('sync'), codeIn = el<HTMLInputElement>('codeIn'), note = el('syncNote');
  const shareButton = el<HTMLButtonElement>('share'), joinButton = document.querySelector<HTMLButtonElement>('#join button')!;
  let waiting = '', watching = false;
  const paintSync = () => {
    bar.hidden = !sharer.on && !viewer.on;
    bar.firstElementChild!.textContent = viewer.on ? waiting || `跟著看 ${showCode(viewer.code)}` : sharer.on ? sharer.label : '';
    bar.lastElementChild!.textContent = viewer.on ? '停止觀看' : '停止分享';
    el('code').hidden = !sharer.on;
    el('code').textContent = sharer.on ? showCode(sharer.code) : '';
    el('shareText').textContent = sharer.on ? '請另一台電腦打開同一個網站，按「同步觀看」，輸入這組代碼。接著關閉這個視窗，按「VR 眼鏡」。' : '戴 VR 眼鏡的人按這裡，取得六位數代碼。';
    shareButton.textContent = sharer.on ? '停止分享' : '取得代碼';
  };
  const sharer = new Sharer(paintSync);
  const viewer = new Viewer({
    camera,
    scene: (p) => {
      const day = parseDay(p.date);
      picker.value = day ? p.date : '';
      light.day = day;
      if (p.season in SEASONS) light.season = p.season as Season;
      if ((SLOTS as readonly string[]).includes(p.slot)) light.slot = p.slot as Slot;
      if ((WEATHERS as readonly string[]).includes(p.weather)) light.weather = p.weather as Weather;
      report.hidden = true;
      light.set(light.season, light.slot);
      for (const f of paints) f();
      night();
      if (watching) resize();
    },
    status: (text) => { waiting = text; paintSync(); },
    ended: (why) => { leaveWatching(); say(why); },
  });
  const pose = (near: boolean): Omit<Pose, 'n'> => {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), round = (v: number) => Math.round(v * 1e4) / 1e4;
    camera.updateWorldMatrix(true, false);
    camera.matrixWorld.decompose(p, q, new THREE.Vector3());
    return { p: [round(p.x), round(p.y), round(p.z)], q: [round(q.x), round(q.y), round(q.z), round(q.w)], near, season: light.season, slot: light.slot, weather: light.weather, date: picker.value };
  };
  let awake: WakeLockSentinel | undefined;
  const enterWatching = () => {
    guide.stop();
    stopWalkingOnly();
    panel.list();
    selected = undefined;
    whole = band.visible = false;
    watching = true;
    waiting = '';
    orbit.pause(true);
    document.body.classList.add('watching');
    hint.hidden = true;
    paintSync();
    resize();
    // 投影時不讓螢幕自動變暗
    void navigator.wakeLock?.request('screen').then((w) => { if (watching) awake = w; else void w.release(); }, () => { /* 不支援時略過 */ });
  };
  const leaveWatching = () => {
    if (!watching) return;
    watching = false;
    waiting = '';
    void awake?.release();
    awake = undefined;
    document.body.classList.remove('watching');
    where.hidden = true;
    orbit.pause(false);
    orbit.go(camera.position.clone(), new THREE.Vector3(0, 0, -6).applyQuaternion(camera.quaternion).add(camera.position), 0);
    paintSync();
    resize();
  };
  const stopWatching = () => { if (watching) { viewer.close(); leaveWatching(); } };
  el('together').onclick = () => { note.textContent = ''; paintSync(); box.showModal(); };
  el('syncClose').onclick = () => box.close();
  // 還在連線時關掉視窗就取消
  box.addEventListener('close', () => { if (!watching) viewer.close(); });
  shareButton.onclick = async () => {
    note.textContent = '';
    if (sharer.on) return sharer.stop();
    stopWatching();
    shareButton.disabled = true;
    shareButton.textContent = '連線中…';
    try { await sharer.start(); } catch (e) { console.info(e); note.textContent = (e as Error).message; } finally { shareButton.disabled = false; paintSync(); }
  };
  el<HTMLFormElement>('join').onsubmit = async (e) => {
    e.preventDefault();
    const code = readCode(codeIn.value);
    note.textContent = code ? '' : '請輸入六位數字的代碼';
    if (!code) return codeIn.focus();
    if (sharer.on) sharer.stop();
    stopWatching();
    joinButton.disabled = true;
    joinButton.textContent = '連線中…';
    try { await viewer.start(code); if (viewer.on) { enterWatching(); box.close(); } } catch (err) { console.info(err); note.textContent = (err as Error).message; } finally { joinButton.disabled = false; joinButton.textContent = '開始觀看'; }
  };
  (bar.lastElementChild as HTMLButtonElement).onclick = () => { if (watching) { stopWatching(); return; } sharer.stop(); };
  addEventListener('pagehide', () => { if (sharer.on) sharer.stop(); viewer.close(); });

  // 頭戴裝置（例如 Meta Quest）：瀏覽器支援時才出現按鈕
  const vrButton = document.getElementById('vr') as HTMLButtonElement;
  const flyBox = document.getElementById('fly') as HTMLFieldSetElement;
  /** 空中巡禮：由校門升空，沿校園外圍順時針繞一圈，面向校內，再降落回校門。介紹文字沿用自動巡禮，沒有的由教室資料組成 */
  const airStops = (route: Route): AirStop[] => {
    const told = new Map(campus.tours.filter((t) => t.kind === 'tour').flatMap((t) => t.stops.map((s) => [s.name, s.text] as const)));
    // 沿校舍方向的座標：u 由校門往信義樓，v 由校門往海邊
    const c = Math.cos(THREE.MathUtils.degToRad(40)), k = Math.sin(THREE.MathUtils.degToRad(40));
    const spot = (u: number, v: number, y: number) => new THREE.Vector3(k * u + c * v, y, k * v - c * u);
    const stop = (id: string, name: string, eye: [u: number, v: number, y: number], look: [u: number, v: number], text = told.get(name) ?? '', stay = route === 'brief' ? 8 : 11): AirStop => {
      const at = spot(...eye), to = spot(...look, 0);
      return { id, name, text, eye: at, yaw: Math.atan2(at.x - to.x, at.z - to.z), stay };
    };
    const hall = (id: string, eye: [number, number, number], look?: [number, number]) => {
      const b = campus.buildings.find((x) => x.id === id)!, [e, n] = b.center;
      const names = [...new Set(b.rooms.value.filter((r) => r.type === 'room').map((r) => r.name))];
      return stop(id, b.name, eye, look ?? [k * e + c * n, c * e - k * n], told.get(b.name) ?? `${b.floors.value} 層樓${names.length ? `，有${names.slice(0, 5).join('、')}${names.length > 5 ? '等' : ''}` : ''}。`);
    };
    const gate = [Math.cos(THREE.MathUtils.degToRad(40)) * 11 + campus.gate.at[0], campus.gate.at[1] - Math.sin(THREE.MathUtils.degToRad(40)) * 11] as const;
    const u = k * gate[0] + c * gate[1], v = c * gate[0] - k * gate[1], up: [number, number, number] = [u, v, 32];
    const start = stop('gate', '準備起飛', [u, v, relief(gate[0], -gate[1]) + 1.65], [u, v + 50], '會從校門慢慢升空，順時針繞校園一圈，再回到這裡。請坐好，看著遠方比較不會暈。', 6);
    const finish = [
      stop('gate', '返回校門', up, [u + 9, v + 48], '巡禮快結束了，接下來會慢慢降落。', 1.5),
      stop('gate', '降落', [u, v, relief(gate[0], -gate[1]) + 1.65], [u, v + 50], '回到校門。', 0),
    ];
    // 精簡版：七個重點站，繞較小的一圈
    if (route === 'brief') return [
      start, stop('gate', '校門', up, [u + 9, v + 48]), hall('b4', [21, -40, 25], [40, 0]), hall('g3', [60, -100, 28]), hall('b9', [150, 66, 34]), hall('b6', [14, 92, 38]),
      stop('b8', '運動場', [-62, 108, 42], [-128, 0]), hall('b3', [-72, -22, 34], [-7, -27]), ...finish,
    ];
    return [
      start,
      stop('gate', '校門', up, [u + 9, v + 48]),
      hall('b4', [21, -40, 25], [40, 0]), hall('g3', [50, -112, 30]), hall('b1', [108, -112, 30]), hall('g1', [172, -48, 34]), hall('b9', [166, 82, 34]), hall('b5', [92, 90, 30]),
      hall('b6', [6, 94, 38]), hall('b8', [-58, 114, 34]), stop('b8', '運動場', [-135, 115, 42], [-190, 20]), hall('b7', [-138, 70, 32]), hall('g4', [-112, -8, 30]), hall('b3', [-76, -22, 34], [-7, -27]),
      stop('dorm1', '學生宿舍', [-118, -182, 36], [-81, -128]), stop('m2', '郭子究音樂文化館', [14, -172, 30], [46, -119]),
      ...finish,
    ];
  };
  const STOPS = ['gate', 'g3', 'b1', 'g1', 'b9', 'b4', 'b5', 'b3', 'g4', 'b6', 'b7', 'b8'];
  void navigator.xr?.isSessionSupported('immersive-vr').then((ok) => {
    vrButton.hidden = flyBox.hidden = !ok;
    // 先載好，按下後才不會等太久
    if (ok) void Promise.all([import('./modes/walk.ts'), import('./modes/vr.ts')]).catch(() => { /* 按下時會再試一次 */ });
  }, () => { /* 不支援時不顯示 */ });
  vrButton.onclick = () => void goVR(null);
  document.getElementById('flyBrief')!.onclick = () => void goVR('brief');
  document.getElementById('flyFull')!.onclick = () => void goVR('full');
  const goVR = async (aloft: Route | null) => {
    vrButton.disabled = flyBox.disabled = true;
    try {
      const session = await navigator.xr!.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['bounded-floor', 'hand-tracking'] });
      const { enterVR } = await import('./modes/vr.ts');
      if (guide.tour) { panel.list(); home(); }
      if (!walking()) await startWalking(atGate);
      if (!walk?.on) { await session.end(); return; }
      let stop = 0;
      reach(0.4);
      const next = <T,>(list: readonly T[], now: T) => list[(list.indexOf(now) + 1) % list.length]!;
      await enterVR(session, {
        renderer, scene, camera, walk, aloft, stops: { brief: airStops('brief'), full: airStops('full') },
        land: (id) => { const b = campus.buildings.find((x) => x.id === id); if (!b || !walk!.visit(b)) atGate(walk!); },
        where: () => placeAt(campus, [walk!.feet.x, -walk!.feet.z], walk!.feet.y),
        hop: (by) => {
          stop = (stop + by + STOPS.length) % STOPS.length;
          const b = campus.buildings.find((x) => x.id === STOPS[stop]);
          if (b) walk!.visit(b); else atGate(walk!);
          return b?.name ?? '校門';
        },
        slot: () => { light.slot = next(SLOTS, light.slot); void applyDay(); night(); return light.slot; },
        weather: () => { const w = next(WEATHERS, light.weather); light.setWeather(w); for (const p of paints) p(); return w; },
        tick: (dt, feet, up) => {
          light.update(dt);
          rain.tick(dt);
          if (up) light.focus(0, 0, 330); else follow(feet.x, feet.z);
          sharer.send(() => pose(!up));
          refine();
          // 遮蔽圖要用一般相機拍
          renderer.xr.enabled = false;
          rain.survey(renderer, scene, ...light.area());
          renderer.xr.enabled = true;
        },
        sharing: () => (sharer.on ? sharer.label : ''),
        ended: () => { reach(1); walk!.sync(); resize(); },
      });
    } catch (e) {
      console.error(e);
      reach(1);
      say('無法進入 VR，請確認已允許瀏覽器使用虛擬實境，再試一次');
    } finally { vrButton.disabled = flyBox.disabled = false; }
  };

  // 點建築；拖曳不算點選
  let down = [0, 0];
  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (walking() || watching || guide.tour) return;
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
    if (renderer.xr.isPresenting) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = walking() || (watching && viewer.latest?.near) ? (w < h ? 72 : 60) : w < h ? 52 : 46;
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
  /** 頭戴裝置要畫兩眼，遠處建築提早換成簡化版 */
  const far = lods.map((l) => l.levels.map((v) => v.distance));
  const reach = (k: number) => lods.forEach((l, i) => l.levels.forEach((v, j) => (v.distance = far[i]![j]! * k)));
  let levels = '';
  const refine = () => {
    for (const l of lods) l.update(camera);
    const seen = lods.map((l) => l.getCurrentLevel()).join();
    if (seen !== levels) { levels = seen; renderer.shadowMap.needsUpdate = rain.stale = true; }
  };

  // 畫面沒有變化就不重畫，手機較省電
  let last = performance.now();
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (renderer.xr.isPresenting) return;
    const real = Math.max(0, now - last) / 1000, dt = Math.min(0.05, real);
    last = now;
    const led = guide.update(Math.min(0.5, real)), lit = light.update(dt), moved = watching ? viewer.update(real) : walking() ? walk!.update(Math.min(0.2, real)) : orbit.update(dt), raining = rain.tick(dt);
    sharer.send(() => pose(walking()));
    if (!(dirty || led || lit || moved || raining)) return;
    dirty = false;
    const close = watching && viewer.latest?.near;
    camera.near = walking() || close ? 0.15 : THREE.MathUtils.clamp(camera.position.y / 30, 0.15, 2);
    mapBox.hidden = whole;
    if (walking()) {
      const { x, y, z } = walk!.feet;
      follow(x, z);
      minimap.mark([x, -z], walk!.yaw);
      const text = placeAt(campus, [x, -z], y);
      where.hidden = false;
      if (where.textContent !== text) where.textContent = text;
    } else if (watching) {
      const { x, y, z } = camera.position;
      if (close) follow(x, z); else light.focus(0, 0, 330);
      minimap.mark([x, -z], new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y);
      where.hidden = !close;
      if (close) { const text = placeAt(campus, [x, -z], y - 1.6); if (where.textContent !== text) where.textContent = text; }
    } else if (!whole) minimap.mark([orbit.controls.target.x, -orbit.controls.target.z], orbit.azimuth());
    if (!mapBox.hidden && mapBox.dataset.drawn !== 'yes') { mapBox.dataset.drawn = 'yes'; minimap.draw(); }
    camera.updateProjectionMatrix();
    refine();
    rain.survey(renderer, scene, ...light.area());
    if (ao) ao.render(); else renderer.render(scene, camera);
    labels.place(camera, stage.clientWidth, stage.clientHeight, selected?.id, walking() || watching);
  };
  requestAnimationFrame(frame);
  document.body.classList.add('ready');
  if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { campusDebug: { airStops, walk: () => walk, sharer, viewer, light, orbit, renderer, night, scene, camera, view: (i: number, id = 'b4') => { const b = campus.buildings.find((x) => x.id === id)!; choose(b); view(b, i); } } });
}

/** 網站剛更新時，瀏覽器可能暫存了舊的檔案；向網站重新取得後自動重整一次 */
const refresh = async () => {
  try {
    if (sessionStorage.getItem('refreshed')) return false;
    sessionStorage.setItem('refreshed', 'yes');
    await fetch(location.pathname, { cache: 'reload' });
    location.reload();
    return true;
  } catch { return false; }
};

start().then(() => { try { sessionStorage.removeItem('refreshed'); } catch { /* 不允許儲存時略過 */ } }, async (e: unknown) => {
  console.error(e);
  const error = document.getElementById('error')!, able = !!document.createElement('canvas').getContext('webgl2');
  if (!able) error.textContent = '這個瀏覽器沒有開啟 3D 顯示功能。請到瀏覽器設定的「系統」開啟「圖形加速」後重新啟動，或改用其他瀏覽器、手機。';
  else if (await refresh()) return;
  error.hidden = false;
});
