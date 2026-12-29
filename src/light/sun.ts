const RAD = Math.PI / 180;
export type Season = '春' | '夏' | '秋' | '冬';
export type Slot = '早晨' | '正午' | '黃昏' | '夜晚';
export const SEASONS: Record<Season, [month: number, day: number]> = { 春: [3, 20], 夏: [6, 21], 秋: [9, 23], 冬: [12, 21] };
export const SLOTS: Slot[] = ['早晨', '正午', '黃昏', '夜晚'];

export interface SunPosition { altitude: number; azimuth: number }

/** 太陽高度角與方位角（弧度，方位自正北順時針）。NOAA 簡化式，精度約 0.5 度。 */
export function sunPosition(date: Date, lat: number, lon: number): SunPosition {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5;
  const g = (2 * Math.PI / 365) * (day - 0.5);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const minutes = (day % 1) * 1440 + eqTime + 4 * lon;
  const hour = (minutes / 4 - 180) * RAD;
  const p = lat * RAD;
  const altitude = Math.asin(Math.sin(p) * Math.sin(decl) + Math.cos(p) * Math.cos(decl) * Math.cos(hour));
  const azimuth = Math.atan2(-Math.sin(hour) * Math.cos(decl), Math.cos(p) * Math.sin(decl) - Math.sin(p) * Math.cos(decl) * Math.cos(hour));
  return { altitude, azimuth: (azimuth + 2 * Math.PI) % (2 * Math.PI) };
}

/** 臺灣時間（UTC+8）轉成 Date */
export const taiwanTime = (year: number, month: number, day: number, hour: number) =>
  new Date(Date.UTC(year, month - 1, day) + (hour - 8) * 36e5);

/** 早晨 8 點、正午為太陽最高時、黃昏為日落前 35 分鐘、夜晚 20 點 */
export function slotHour(when: Season | [month: number, day: number], slot: Slot, lat: number, lon: number, year = new Date().getFullYear()): number {
  if (slot === '早晨') return 8;
  if (slot === '夜晚') return 20;
  const [m, d] = typeof when === 'string' ? SEASONS[when] : when;
  const alt = (h: number) => sunPosition(taiwanTime(year, m, d, h), lat, lon).altitude;
  if (slot === '正午') {
    let best = 11;
    for (let h = 11; h <= 13; h += 1 / 60) if (alt(h) > alt(best)) best = h;
    return best;
  }
  let set = 16;
  while (alt(set) > -0.0145) set += 1 / 60;
  return set - 35 / 60;
}
