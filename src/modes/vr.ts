import * as THREE from 'three';
import { Air, type AirStop } from './air.ts';
import type { WalkMode } from './walk.ts';

const PACE = 2.6, TURN = Math.PI / 6;
/** 標準手把的按鍵編號 */
const TRIGGER = 0, LOWER = 4, UPPER = 5;
/** 左扳機或左手捏合：短按換下一站，按住這麼久（毫秒）就離開 */
const LEAVE = 2000, TAP = 800;

/** 空中巡禮的兩種長度 */
export type Route = 'brief' | 'full';
const ROUTES: Route[] = ['brief', 'full'];

interface Host {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; walk: WalkMode;
  /** 每一格的光線、雨與陰影更新 */ tick: (dt: number, feet: THREE.Vector3, aloft: boolean) => void;
  /** 空中巡禮的各站：完整與精簡 */ stops: Record<Route, AirStop[]>;
  /** 進入後直接開始哪一種空中巡禮 */ aloft: Route | null;
  /** 從空中回到這一站旁的地面 */ land: (id: string) => void;
  /** 目前所在位置的文字 */ where: () => string;
  /** 換到下一站或上一站，回傳站名 */ hop: (by: number) => string;
  /** 換下一個時段，回傳名稱 */ slot: () => string;
  /** 換下一種天氣，回傳名稱 */ weather: () => string;
  /** 同步觀看的代碼，沒有分享時為空字串 */ sharing: () => string;
  ended: () => void;
}

/** 頭戴裝置模式：左搖桿走動、右搖桿轉向、右扳機瞬間移動，碰撞與步行模式相同。
 *  沒有手把時用雙手：右手捏合移動、左手捏合換站，左手捏住不放離開 */
export async function enterVR(session: XRSession, host: Host) {
  const { renderer, scene, camera, walk } = host, xr = renderer.xr;
  const rig = new THREE.Group(), feet = walk.feet;
  let heading = walk.yaw, height = feet.y, ready = false;
  const head = new THREE.Vector3(), quat = new THREE.Quaternion(), dir = new THREE.Vector3(), euler = new THREE.Euler();

  // 手把：左手掛說明牌，右手發出瞄準弧線
  const board = plaque();
  const hands = [0, 1].map((i) => {
    const grip = xr.getControllerGrip(i), aim = xr.getController(i);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.09, 4, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2b3032', fog: false }));
    grip.add(body);
    const hand = { grip, aim, side: '' as string, held: [] as boolean[], pad: undefined as Gamepad | undefined, turned: false, busy: false, bare: false, pinch: false, since: 0 };
    aim.addEventListener('connected', (e) => {
      const source = (e as unknown as { data: XRInputSource }).data;
      hand.side = source.handedness;
      hand.pad = source.gamepad;
      hand.bare = !!source.hand || source.profiles.some((p) => p.includes('hand'));
      hand.held = [];
      if (hand.side !== 'left') return;
      // 徒手時說明牌浮在手的上方，正對眼睛
      if (hand.bare) scene.add(board.mesh);
      else { grip.add(board.mesh); board.home(); }
    });
    aim.addEventListener('disconnected', () => { if (hand.side === 'left') board.mesh.removeFromParent(); hand.side = ''; hand.pad = undefined; hand.pinch = false; hand.since = 0; hand.held = []; });
    // 有些瀏覽器的手勢不提供按鍵狀態，改由選取事件得知
    aim.addEventListener('selectstart', () => (hand.pinch = true));
    aim.addEventListener('selectend', () => (hand.pinch = false));
    rig.add(grip, aim);
    return hand;
  });
  const arc = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(31 * 3), 3)), new THREE.LineBasicMaterial({ color: '#b23a27', fog: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.38, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#b23a27', fog: false, side: THREE.DoubleSide }));
  arc.frustumCulled = ring.frustumCulled = false;
  arc.visible = ring.visible = false;
  scene.add(rig, arc, ring);

  /** 拋物線瞄準地面，回傳可以站的落點 */
  const aimed = (from: THREE.Object3D): THREE.Vector3 | null => {
    const p = from.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3(0, 0, -1).applyQuaternion(from.getWorldQuaternion(quat)).multiplyScalar(9), line = arc.geometry.getAttribute('position') as THREE.BufferAttribute;
    let spot: THREE.Vector3 | null = null, n = 0;
    line.setXYZ(0, p.x, p.y, p.z);
    for (n = 1; n <= 30; n++) {
      const q = p.clone().addScaledVector(v, 0.06);
      const hit = walk.hit(p, q);
      if (hit) { line.setXYZ(n, hit.x, hit.y, hit.z); spot = walk.standable(hit); break; }
      line.setXYZ(n, q.x, q.y, q.z);
      p.copy(q);
      v.y -= 9.8 * 0.06;
    }
    line.needsUpdate = true;
    arc.geometry.setDrawRange(0, Math.min(n, 30) + 1);
    return spot;
  };

  let note = '', until = 0, mark: THREE.Vector3 | null = null, last = 0;
  const say = (text: string) => { note = text; until = performance.now() + 4000; };
  /** 讓頭部正下方對準腳的位置 */
  const settle = () => {
    head.copy(camera.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading);
    rig.position.set(feet.x - head.x, height, feet.z - head.z);
    rig.rotation.y = heading;
    rig.updateMatrixWorld(true);
  };
  // 空中巡禮：anchor 為起飛當下頭部在活動範圍內的位置，twist 為活動範圍與巡禮面向的夾角，之後真實的走動與轉頭照常
  const anchor = new THREE.Vector3(), sign = caption();
  let twist = 0;
  const air = new Air(host.stops.full, () => {
    const own = euler.setFromQuaternion(camera.quaternion, 'YXZ').y, side = own + 0.76;
    twist = -own;
    anchor.copy(camera.position);
    // 介紹牌放在左側，讓出正前方
    sign.mesh.position.set(0, -0.3, -1.9).applyAxisAngle(THREE.Object3D.DEFAULT_UP, side).add(anchor);
    sign.mesh.rotation.set(-0.12, side, 0, 'YXZ');
    sign.mesh.visible = true;
    board.mesh.visible = false;
  }, () => { heading = air.yaw + twist; land(false); });
  camera.add(air.shade);
  rig.add(sign.mesh);
  const ray = new THREE.Raycaster(), beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1.8)]), new THREE.LineBasicMaterial({ color: '#b23a27', fog: false }));
  beam.visible = false;
  /** 右手指著第幾個按鈕，沒有時為 -1 */
  const hover = () => {
    const right = hands.find((h) => h.side === 'right'), keys = air.on ? sign.keys : board.keys;
    beam.visible = false;
    if (!right || (air.on ? !sign.mesh.visible : !board.mesh.parent)) return -1;
    for (const key of keys) key.updateWorldMatrix(true, false);
    right.aim.updateWorldMatrix(true, false);
    const at = right.aim.getWorldPosition(new THREE.Vector3());
    // 指著按鈕，或手直接碰到按鈕
    const near = keys.map((key) => at.distanceTo(key.getWorldPosition(dir))), least = Math.min(...near);
    if (least < 0.07) return near.indexOf(least);
    ray.set(at, dir.set(0, 0, -1).applyQuaternion(right.aim.getWorldQuaternion(quat)));
    if (air.on) {
      // 指向介紹牌時顯示一條線，方便對準
      right.aim.add(beam);
      sign.mesh.updateWorldMatrix(true, true);
      beam.visible = ray.intersectObject(sign.mesh, true).length > 0;
    }
    return keys.findIndex((key) => ray.intersectObject(key, false).length > 0);
  };
  /** 回到地面；turn 為是否改為面向那棟樓 */
  const land = (turn = true) => {
    const { id } = air.stop;
    air.end();
    sign.mesh.visible = beam.visible = false;
    board.mesh.visible = true;
    host.land(id);
    if (turn) face(); else { height = feet.y; settle(); say('巡禮結束'); }
  };
  const face = () => { heading = walk.yaw - euler.setFromQuaternion(camera.quaternion, 'YXZ').y; height = feet.y; settle(); };

  const bare = () => hands.some((h) => h.bare && h.side);
  const loop = (now: number) => {
    // 頭戴裝置給的時間偶爾會倒退，負的時間差會讓高度與光線失控
    const dt = THREE.MathUtils.clamp(last ? (now - last) / 1000 : 0, 0, 0.1);
    last = now;
    xr.updateCamera(camera);
    if (!ready) {
      // 等到追蹤到頭部才定位
      if (camera.position.lengthSq() < 1e-6) return void renderer.render(scene, camera);
      ready = true;
      face();
      if (host.aloft) { air.load(host.stops[host.aloft]); air.start(); }
    }
    // 真實走動：頭部移到哪，腳就跟到哪；撞牆時整個人停在牆前
    head.copy(camera.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading).add(rig.position);
    let dx = head.x - feet.x, dz = head.z - feet.z;
    const over = hover();
    board.light(over);
    sign.light(over, air);
    for (const h of hands) {
      const axes = h.pad?.axes ?? [], x = axes[2] ?? 0, y = axes[3] ?? 0;
      if (h.side === 'left' && !air.on && Math.hypot(x, y) > 0.15) {
        // 朝頭部面對的方向走
        camera.getWorldDirection(dir);
        const yaw = Math.atan2(-dir.x, -dir.z), s = Math.sin(yaw), c = Math.cos(yaw), step = PACE * dt;
        dx += (s * y + c * x) * step;
        dz += (c * y - s * x) * step;
      }
      if (h.side === 'right' && !air.on) {
        if (Math.abs(x) > 0.7 && !h.turned) { heading -= Math.sign(x) * TURN; h.turned = true; settle(); }
        if (Math.abs(x) < 0.4) h.turned = false;
      }
      const down = (i: number) => !!h.pad?.buttons[i]?.pressed || (i === TRIGGER && h.pinch), hit = (i: number) => down(i) && !h.held[i];
      if (h.side === 'right') {
        if (hit(TRIGGER)) {
          if (over >= 0) {
            h.busy = true;
            if (air.on) { if (over === 1) land(); else air.hop(over - 1); }
            else if (over < ROUTES.length) { air.load(host.stops[ROUTES[over]!]); air.start(); }
            else { say(host.hop(over === ROUTES.length ? -1 : 1)); face(); }
            dx = dz = 0;
          }
          else if (air.on) { h.busy = true; air.toggle(); }
        }
        if (h.busy) { if (!down(TRIGGER)) h.busy = false; }
        else if (down(TRIGGER)) { mark = aimed(h.aim); arc.visible = true; ring.visible = !!mark; if (mark) ring.position.copy(mark).y += 0.03; }
        else if (h.held[TRIGGER]) { arc.visible = ring.visible = false; if (mark) { feet.copy(mark); height = mark.y; dx = dz = 0; settle(); } mark = null; }
        for (const [i, by] of [[LOWER, 1], [UPPER, -1]] as const) if (hit(i)) { if (air.on) air.hop(by); else { say(host.hop(by)); dx = dz = 0; face(); } }
      } else if (h.side === 'left') {
        if (down(TRIGGER)) {
          h.since ||= now;
          const rest = LEAVE - (now - h.since);
          if (rest <= 0) { void session.end(); return; }
          if (rest < LEAVE - TAP) say('繼續捏住就會離開');
        } else if (h.since) {
          // 捏到一半放開是取消離開，不換站
          if (now - h.since < TAP) { if (air.on) air.hop(1); else { say(host.hop(1)); dx = dz = 0; face(); } } else until = 0;
          h.since = 0;
        }
        if (hit(LOWER)) say(host.slot());
        if (hit(UPPER)) say(host.weather());
      }
      h.held = [0, 1, 2, 3, 4, 5].map(down);
    }
    if (air.on) {
      air.update(dt);
    }
    if (air.on && sign.mesh.visible) {
      heading = air.yaw + twist;
      rig.position.copy(anchor).applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading).multiplyScalar(-1).add(air.at);
      rig.rotation.y = heading;
      rig.updateMatrixWorld(true);
      sign.write(air.stop.name, air.stop.text, air.count, air.playing ? '' : '已暫停', bare());
    } else {
      if (Math.hypot(dx, dz) > 1e-5) walk.advance(dx, dz);
      height += (feet.y - height) * (1 - Math.exp(-dt * 12));
      settle();
    }
    for (const h of hands) if (h.bare && h.side === 'left') {
      // 放在手的左上方，不擋住正前方
      camera.getWorldDirection(dir);
      h.grip.getWorldPosition(board.mesh.position).addScaledVector(dir.set(dir.z, 0, -dir.x).normalize(), 0.13).y += 0.1;
      board.mesh.lookAt(camera.getWorldPosition(head));
    }
    board.write(now < until ? note : host.where(), host.sharing(), bare());
    host.tick(dt, feet, air.on);
    renderer.render(scene, camera);
  };

  const keep = { near: camera.near, far: camera.far };
  camera.near = 0.1;
  camera.far = 3200;
  camera.rotation.order = 'XYZ';
  rig.add(camera);
  xr.enabled = true;
  xr.setReferenceSpaceType('local-floor');
  // 一體機需要同時畫兩眼：略降解析度，邊緣以較低解析度繪製
  xr.setFramebufferScaleFactor(0.9);
  xr.setFoveation(1);
  let over = false;
  const close = () => {
    if (over) return;
    over = true;
    renderer.setAnimationLoop(null);
    walk.yaw = heading + euler.setFromQuaternion(camera.quaternion, 'YXZ').y;
    if (air.on) land(false);
    xr.enabled = false;
    camera.remove(air.shade);
    rig.remove(camera);
    scene.remove(rig, arc, ring, board.mesh);
    camera.scale.set(1, 1, 1);
    camera.zoom = 1;
    camera.near = keep.near;
    camera.far = keep.far;
    host.ended();
  };
  session.addEventListener('end', close);
  try { await xr.setSession(session); } catch (e) { close(); throw e; }
  xr.setFoveation(1);
  renderer.setAnimationLoop(loop);
}

/** 可以重畫的文字牌 */
function label(w: number, h: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new THREE.CanvasTexture(c);
  c.width = w;
  c.height = h;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return {
    mesh: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, fog: false, toneMapped: false, side: THREE.DoubleSide })),
    draw(paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) { g.clearRect(0, 0, w, h); paint(g, w, h); map.needsUpdate = true; },
  };
}

/** 空中巡禮時浮在左側的介紹牌，下緣依序是上一站、回到地面、下一站的按鈕 */
function caption() {
  const { mesh, draw } = label(900, 640), font = "'Noto Sans TC', sans-serif";
  const names = ['上一站', '回到地面', '下一站'], presses = names.map(() => label(300, 160)), keys = presses.map((p) => p.mesh);
  mesh.scale.set(0.98, 0.7, 1);
  mesh.visible = false;
  // 牌子本身有縮放，按鈕以牌子的寬高為單位
  keys.forEach((key, i) => { key.scale.set(0.31, 0.23, 1); key.position.set((i - 1) * 0.345, -0.65, 0.002); mesh.add(key); });
  // 畫在暗邊之上，飛行中也看得清楚
  for (const [i, m] of [mesh, ...keys].entries()) { m.renderOrder = 1000 + i; m.material.transparent = true; }
  let shown = '';
  return {
    mesh, keys,
    /** 指到的按鈕變色，沒有站可以去的按鈕變淡 */
    light(on: number, air: Air) {
      keys.forEach((key, i) => {
        const live = i === 1 || air.can(i - 1);
        key.material.opacity = live ? 1 : 0.35;
        key.material.color.set(live && i === on ? '#ffb9a8' : '#ffffff');
      });
    },
    write(name: string, text: string, count: string, state: string, bare: boolean) {
      if (!shown) presses.forEach((press, i) => press.draw((g, w, h) => { g.fillStyle = '#2b3032'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7f5ef'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 60px ${font}`; g.fillText(names[i]!, w / 2, h / 2 + 4); }));
      const now = [name, count, state, bare].join();
      if (now === shown) return;
      shown = now;
      draw((g, w, h) => {
        g.fillStyle = '#f7f5ef';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#b23a27';
        g.fillRect(0, 0, w, 12);
        g.textBaseline = 'top';
        g.fillStyle = '#5d6463';
        g.font = `400 36px ${font}`;
        g.fillText([count, state].filter(Boolean).join('　') || '空中巡禮', 48, 40);
        g.fillStyle = '#2b3032';
        g.font = `700 78px 'LXGW WenKai TC', ${font}`;
        g.fillText(name, 48, 92, w - 96);
        g.font = `400 44px ${font}`;
        // 逐字換行，標點不放在行首
        let line = '', y = 206;
        for (const ch of text) {
          if (g.measureText(line + ch).width > w - 96 && !'，。、；：）'.includes(ch)) { g.fillText(line, 48, y); line = ''; y += 62; }
          line += ch;
        }
        g.fillText(line, 48, y);
        g.font = `400 34px ${font}`;
        g.fillStyle = '#5d6463';
        g.fillText(bare ? '左手捏一下：下一站，捏住：離開' : 'A／B：換站，左扳機按住：離開', 48, h - 104);
        g.fillText(bare ? '右手捏一下：暫停或繼續' : '右扳機：暫停或繼續', 48, h - 56);
      });
    },
  };
}

/** 左手的說明牌 */
function plaque() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, map = new THREE.CanvasTexture(c);
  c.width = 768;
  c.height = 512;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.16), new THREE.MeshBasicMaterial({ map, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  const home = () => { mesh.position.set(0, 0.09, -0.06); mesh.rotation.set(-0.6, 0, 0); };
  home();
  // 說明牌上緣的按鈕
  const presses = ['精簡巡禮 3 分半', '完整巡禮 7 分鐘', '上一站', '下一站'].map((text, i) => {
    const press = label(300, 160), [name, time] = [text.slice(0, 4), text.slice(5)];
    press.mesh.scale.set(0.117, 0.064, 1);
    press.mesh.position.set(i % 2 ? 0.0615 : -0.0615, i < 2 ? 0.118 : 0.19, 0.002);
    mesh.add(press.mesh);
    return { mesh: press.mesh, paint: () => press.draw((g, w, h) => { g.fillStyle = '#2b3032'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7f5ef'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "700 58px 'Noto Sans TC', sans-serif"; g.fillText(name, w / 2, time ? 58 : h / 2 + 4); g.font = "400 38px 'Noto Sans TC', sans-serif"; g.fillText(time, w / 2, 118); }) };
  });
  let shown = '';
  return {
    mesh, keys: presses.map((p) => p.mesh), /** 裝回手把上的位置 */ home,
    /** 指到按鈕時變色 */
    light(on: number) { presses.forEach((p, i) => p.mesh.material.color.set(i === on ? '#ffb9a8' : '#ffffff')); },
    write(title: string, extra: string, bare: boolean) {
      if (!shown) for (const p of presses) p.paint();
      const state = [title, extra, bare].join();
      if (state === shown) return;
      shown = state;
      g.fillStyle = '#f7f5ef';
      g.fillRect(0, 0, 768, 512);
      g.fillStyle = '#b23a27';
      g.fillRect(0, 0, 768, 14);
      g.fillStyle = '#2b3032';
      g.textBaseline = 'top';
      g.font = "700 64px 'Noto Sans TC', sans-serif";
      g.fillText(title, 40, 44, 690);
      g.font = "400 38px 'Noto Sans TC', sans-serif";
      (bare
        ? ['右手捏合：瞄準地面，放開後移過去', '左手捏一下：換下一站', '左手捏住 2 秒：離開', '轉身或轉頭：看四周', '右手指著上方按鈕捏一下：', '　換站或空中巡禮']
        : ['左搖桿走動，右搖桿轉向', '右扳機：瞄準地面，放開後移過去', 'A／B：下一站／上一站', 'X／Y：換時段／換天氣', '左扳機：下一站，按住 2 秒離開', 'Meta 鍵：離開']).forEach((t, i) => g.fillText(t, 40, 142 + i * 51, 690));
      g.fillStyle = '#b23a27';
      g.font = "700 38px 'Noto Sans TC', sans-serif";
      g.fillText(extra, 40, 452, 690);
      map.needsUpdate = true;
    },
  };
}
