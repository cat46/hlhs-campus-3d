/** 同步觀看傳送的內容：只有鏡頭位置、視線方向、時段與天氣，不含任何個人資料 */
export interface Pose {
  /** 流水號，較舊的不採用 */ n: number;
  p: [x: number, y: number, z: number];
  q: [x: number, y: number, z: number, w: number];
  /** 步行或 VR，視野較廣 */ near: boolean;
  season: string; slot: string; weather: string;
  /** 指定的日期，沒有時為空字串 */ date: string;
}

const CODE = /^\d{6}$/;
export const newCode = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000));
/** 允許全形數字、空格與連字號 */
export const readCode = (text: string): string | null => { const t = text.normalize('NFKC').replace(/[\s-]/g, ''); return CODE.test(t) ? t : null; };
export const showCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

const numbers = (v: unknown, size: number, limit: number) => Array.isArray(v) && v.length === size && v.every((x) => typeof x === 'number' && Math.abs(x) <= limit);
/** 收到的內容來自網路，格式不對就不採用 */
export function readPose(v: unknown): Pose | null {
  if (typeof v !== 'object' || !v) return null;
  const o = v as Pose;
  if (!Number.isFinite(o.n) || !numbers(o.p, 3, 5000) || !numbers(o.q, 4, 1.01) || Math.hypot(...o.q) < 0.9 || typeof o.near !== 'boolean') return null;
  return [o.season, o.slot, o.weather, o.date].every((t) => typeof t === 'string' && t.length <= 10) ? o : null;
}
