import * as THREE from 'three';
import type { DataConnection, Peer } from 'peerjs';
import { newCode, readPose, showCode, type Pose } from '../data/pose.ts';

const PREFIX = 'hlhs-campus-3d-', MOST = 8, GAP = 50, BEAT = 1000, SILENT = 5000;
const open = async (id?: string): Promise<Peer> => { const { Peer } = await import('peerjs'); return id ? new Peer(id) : new Peer(); };
const BLOCKED = '連不上配對服務。學校網路可能擋住了，請改用手機分享的網路再試一次';

/** 分享端：把鏡頭位置傳給輸入代碼的人 */
export class Sharer {
  code = '';
  private peer?: Peer;
  private viewers = new Set<DataConnection>();
  private sent = 0;
  private n = 0;
  private last = '';
  constructor(private changed: () => void) {}
  get on() { return !!this.code; }
  get count() { return this.viewers.size; }
  get label() { return `同步代碼 ${showCode(this.code)}（${this.count} 人觀看）`; }

  async start(): Promise<void> {
    if (this.peer) return;
    for (let tries = 0; ; tries++) {
      const code = newCode(), peer = await open(PREFIX + code);
      this.peer = peer;
      try {
        await new Promise<void>((ok, no) => {
          const late = setTimeout(() => no(new Error(BLOCKED)), 15000);
          peer.once('open', () => { clearTimeout(late); ok(); });
          peer.on('error', (e) => { clearTimeout(late); no(e.type === 'unavailable-id' ? e : new Error(BLOCKED)); });
        });
      } catch (e) {
        peer.destroy();
        this.peer = undefined;
        if ((e as { type?: string }).type === 'unavailable-id' && tries < 3) continue;
        throw e;
      }
      this.code = code;
      peer.on('connection', (c) => {
        if (this.viewers.size >= MOST) { c.on('open', () => { c.send({ full: true }); setTimeout(() => c.close(), 500); }); return; }
        c.on('open', () => { this.viewers.add(c); this.last = ''; this.changed(); });
        const gone = () => { if (this.viewers.delete(c)) this.changed(); };
        c.on('close', gone);
        c.on('error', gone);
      });
      // 與配對服務斷線不影響已連上的人；重新登記後，新的人才能加入
      const again = () => { if (this.peer !== peer || peer.destroyed || !peer.disconnected) return; peer.reconnect(); setTimeout(again, 5000); };
      peer.on('disconnected', () => setTimeout(again, 2000));
      this.changed();
      return;
    }
  }

  /** 每格呼叫；沒有變化時每秒只送一次，讓對方知道還連著 */
  send(make: () => Omit<Pose, 'n'>) {
    const now = performance.now();
    if (!this.viewers.size || now - this.sent < GAP) return;
    const pose = make(), text = JSON.stringify(pose);
    if (text === this.last && now - this.sent < BEAT) return;
    this.last = text;
    this.sent = now;
    this.n++;
    for (const c of this.viewers) if (c.open) void c.send({ ...pose, n: this.n });
  }

  stop() {
    const peer = this.peer;
    for (const c of this.viewers) if (c.open) void c.send({ bye: true });
    this.viewers.clear();
    this.peer = undefined;
    this.code = '';
    // 等道別送出再關閉
    setTimeout(() => peer?.destroy(), 400);
    this.changed();
  }
}

interface ViewHost { camera: THREE.PerspectiveCamera; /** 時段、天氣或視野改變 */ scene: (p: Pose) => void; status: (text: string) => void; ended: (why: string) => void }

/** 觀看端：平滑跟隨對方的鏡頭 */
export class Viewer {
  code = '';
  latest: Pose | null = null;
  private peer?: Peer;
  private link?: DataConnection;
  private heard = 0;
  private timer = 0;
  private lost = false;
  private fresh = true;
  private settled = false;
  private goal = new THREE.Vector3();
  private turn = new THREE.Quaternion();
  private euler = new THREE.Euler();
  private run = 0;
  private abort?: () => void;
  constructor(private host: ViewHost) {}
  get on() { return !!this.latest; }

  /** 收到第一筆位置才算連上 */
  async start(code: string): Promise<void> {
    this.close();
    const run = ++this.run, peer = await open();
    if (run !== this.run) { peer.destroy(); return; }
    this.peer = peer;
    this.code = code;
    this.fresh = true;
    try {
      await new Promise<void>((ok, no) => {
        const late = setTimeout(() => no(new Error(peer.open ? '找到對方了，但兩台裝置連不起來。請讓兩台連同一個網路，或都改用手機分享的網路' : BLOCKED)), 20000);
        const fail = (text: string) => { clearTimeout(late); no(new Error(text)); };
        this.abort = () => fail('');
        peer.on('error', (e) => { if (!this.on) fail(e.type === 'peer-unavailable' ? '找不到這組代碼。請確認對方還在分享，並重新核對六位數字' : BLOCKED); });
        peer.once('open', () => this.connect(peer, () => { clearTimeout(late); ok(); }, fail));
      });
    } catch (e) { if (run === this.run) this.close(); throw e; }
    if (run !== this.run) throw new Error('');
    // 對方斷線或眼鏡休眠時提示，並持續嘗試重新連上
    let tries = 0;
    this.timer = window.setInterval(() => {
      const lost = performance.now() - this.heard > SILENT;
      if (lost !== this.lost) { this.lost = lost; tries = 0; this.host.status(lost ? '等待對方畫面…' : ''); }
      if (!lost) return;
      if (++tries > 40) return this.finish('與對方斷線了，請重新輸入代碼');
      if (tries % 4 !== 0 || this.link?.open) return;
      if (peer.disconnected && !peer.destroyed) peer.reconnect(); else this.connect(peer);
    }, 2000);
  }

  private connect(peer: Peer, ready?: () => void, fail?: (text: string) => void) {
    const link = peer.connect(PREFIX + this.code, { serialization: 'json', reliable: false });
    if (!link) return;
    this.link?.close();
    this.link = link;
    let last = 0;
    link.on('data', (data) => {
      if (this.link !== link) return;
      const note = data as { bye?: boolean; full?: boolean } | null;
      if (note?.full) { const text = '觀看人數已滿，請稍後再試'; if (fail && !this.on) fail(text); else this.finish(text); return; }
      if (note?.bye) return this.finish('對方已停止分享');
      const p = readPose(data);
      if (!p || p.n <= last) return;
      last = p.n;
      this.heard = performance.now();
      const old = this.latest;
      this.latest = p;
      this.goal.set(...p.p);
      // 頭部左右傾斜不跟著轉，大螢幕看比較不會暈
      this.euler.setFromQuaternion(this.turn.set(...p.q).normalize(), 'YXZ').z = 0;
      this.turn.setFromEuler(this.euler);
      this.settled = false;
      if (!old || old.near !== p.near || old.season !== p.season || old.slot !== p.slot || old.weather !== p.weather || old.date !== p.date) this.host.scene(p);
      ready?.();
    });
  }

  /** 回傳鏡頭是否移動 */
  update(dt: number): boolean {
    if (!this.on || this.settled) return false;
    const { position, quaternion } = this.host.camera, k = 1 - Math.exp(-dt * 9), jump = this.fresh || position.distanceTo(this.goal) > 8;
    this.fresh = false;
    if (jump) { position.copy(this.goal); quaternion.copy(this.turn); } else { position.lerp(this.goal, k); quaternion.slerp(this.turn, k); }
    this.settled = position.distanceTo(this.goal) < 0.002 && quaternion.angleTo(this.turn) < 0.0005;
    return true;
  }

  private finish(why: string) { this.close(); this.host.ended(why); }
  close() {
    this.run++;
    this.abort?.();
    this.abort = undefined;
    clearInterval(this.timer);
    this.peer?.destroy();
    this.peer = this.link = undefined;
    this.latest = null;
    this.lost = false;
  }
}
