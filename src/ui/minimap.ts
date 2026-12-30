import type { Campus, Point } from '../data/campus.ts';

/** 地圖範圍，單位公尺：右為東北（和平樓側），下為海側。與開場鳥瞰的方向一致 */
const X0 = -285, X1 = 218, Y0 = -108, Y1 = 58, HEADING = (40 * Math.PI) / 180, S = Math.sin(HEADING), C = Math.cos(HEADING), O: Point = [-28.8, -78.2];
/** 地圖上的短名；空字串表示太擠不寫 */
const NAMES: Record<string, string> = { b1: '舊館', s1: '觀海平台', s2: '', s3: '' };

/** 小地圖：平常顯示位置與方向；放大後點一下就能前往 */
export class Minimap {
  private canvas = document.createElement('canvas');
  private pin = document.createElement('i');
  private root: HTMLElement;
  private body: HTMLElement;
  private campus: Campus;
  private at: Point = [0, 0];
  private toggle: HTMLButtonElement;
  private route: Point[] | null = null;

  constructor(root: HTMLElement, campus: Campus, go: (p: Point) => void) {
    this.root = root;
    this.campus = campus;
    this.body = root.querySelector('.sheet')!;
    this.toggle = root.querySelector('button')!;
    this.body.append(this.canvas, this.pin);
    this.toggle.onclick = () => this.open(!this.big);
    this.canvas.onclick = (e) => {
      if (!this.big) return this.open(true);
      const r = this.canvas.getBoundingClientRect(), x = X0 + ((e.clientX - r.left) / r.width) * (X1 - X0), y = Y0 + ((e.clientY - r.top) / r.height) * (Y1 - Y0);
      this.open(false);
      go([O[0] + x * S + y * C, O[1] + x * C - y * S]);
    };
    addEventListener('resize', () => this.draw());
    // 字型載入後重畫一次樓名
    void document.fonts?.ready.then(() => this.draw());
  }

  get big() { return this.root.classList.contains('big'); }
  open(on: boolean) {
    this.root.classList.toggle('big', on);
    this.toggle.textContent = on ? '收起地圖' : '放大地圖';
    this.toggle.setAttribute('aria-expanded', String(on));
    this.draw();
    if (on) this.body.scrollLeft = this.spot(this.at)[0] * this.canvas.clientWidth - this.body.clientWidth / 2;
  }

  /** 在地圖上的比例位置 */
  private spot([e, n]: Point): Point { const u = e - O[0], v = n - O[1]; return [(u * S + v * C - X0) / (X1 - X0), (u * C - v * S - Y0) / (Y1 - Y0)]; }

  /** 畫上或清除帶路路線 */
  chart(path: Point[] | null) { this.route = path; this.draw(); }

  /** 尺寸改變時才重畫底圖，移動時只動指標 */
  draw() {
    const w = this.canvas.clientWidth;
    if (!w) return;
    const dpr = Math.min(devicePixelRatio, 2), h = (w * (Y1 - Y0)) / (X1 - X0), g = this.canvas.getContext('2d')!, { site, buildings } = this.campus, big = this.big;
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    g.scale(dpr, dpr);
    const path = (p: Point[]) => { g.beginPath(); for (const q of p) { const [x, y] = this.spot(q); g.lineTo(x * w, y * h); } };
    const fill = (c: string, p: Point[]) => { g.fillStyle = c; path(p); g.fill(); };
    g.fillStyle = '#e9e7df';
    g.fillRect(0, 0, w, h);
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = '#c9cac6';
    for (const r of site.roads) { g.lineWidth = (r.width * w) / (X1 - X0); path(r.line); g.stroke(); }
    fill('#f8f6f0', site.campus);
    fill('#c3cebd', site.stadium.ground);
    fill('#cf9f94', site.stadium.track);
    fill('#b7c5b0', site.stadium.infield);
    for (const l of site.lawns) fill('#c3cebd', l);
    for (const c of site.courts) fill(c.name === '操場' ? '#c3cebd' : c.name === '網球場' ? '#a9bccd' : '#cfaaa0', c.shape);
    for (const b of buildings) {
      fill(b.color, b.footprint);
      g.lineWidth = 0.75; g.strokeStyle = '#2b303266'; g.closePath(); g.stroke();
    }
    if (this.route) {
      path(this.route);
      g.lineWidth = big ? 4 : 2;
      g.strokeStyle = '#b23a27';
      g.stroke();
    }
    if (!big) return;
    g.font = "700 13px 'Noto Sans TC', 'PingFang TC', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 3.5;
    g.strokeStyle = '#f8f6f0';
    g.fillStyle = '#2b3032';
    const write = (t: string, p: Point) => { const [x, y] = this.spot(p); if (x < 0.02 || x > 0.98 || y < 0.03 || y > 0.97) return; g.strokeText(t, x * w, y * h); g.fillText(t, x * w, y * h); };
    const middle = (p: Point[]): Point => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
    for (const c of site.courts) write(c.name, middle(c.shape));
    write('田徑場', middle(site.stadium.infield));
    for (const b of buildings) if (b.zone !== 'dorm') write(NAMES[b.id] ?? b.name.replace(/（.*）/, ''), b.center);
    write('校門', this.campus.gate.at);
    // 指北針：正北在這張圖上的方向
    g.save();
    g.translate(w - 20, 24);
    g.rotate(Math.atan2(C, S));
    g.fillStyle = '#b23a27';
    g.beginPath(); g.moveTo(0, -13); g.lineTo(5, 5); g.lineTo(-5, 5); g.fill();
    g.restore();
    const a = Math.atan2(C, S);
    g.fillText('北', w - 20 - Math.sin(a) * 14, 24 + Math.cos(a) * 14);
  }

  /** yaw 為場景中的視線方向（繞 Y 軸，0 為正北） */
  mark(p: Point, yaw: number) {
    this.at = p;
    const [x, y] = this.spot(p), out = x < 0 || x > 1 || y < 0 || y > 1;
    this.pin.hidden = out;
    this.pin.style.left = `${x * 100}%`;
    this.pin.style.top = `${y * 100}%`;
    const e = -Math.sin(yaw), n = Math.cos(yaw), u = e * S + n * C, v = e * C - n * S;
    this.pin.style.rotate = `${Math.atan2(u, -v)}rad`;
  }
}
