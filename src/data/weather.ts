import { SLOTS, type Season, type Slot } from '../light/sun.ts';
import type { Weather } from '../light/daylight.ts';

/** 某一時段的天氣；kind 區分實測與預報。weather 為 null 表示只知道沒下雨，不知道晴或陰 */
export interface Moment { weather: Weather | null; text: string; temp: number | null; rain: number | null; kind: '觀測' | '預報' | '推算' }
export interface WeatherFile { station: string; updated: string | null; days: Record<string, Partial<Record<Slot, Moment>>> }
/** 一年份的推算天氣，自 1 月 1 日起每天四個時段。sky：S 晴、C 陰、R 雨、- 缺 */
export interface History { sky: string; temp: (number | null)[]; rain: number[] }
export const HISTORY_FROM = 2017;
export type Day = [year: number, month: number, day: number];

export const parseDay = (text: string): Day | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const d: Day = [Number(m[1]), Number(m[2]), Number(m[3])], t = new Date(Date.UTC(d[0], d[1] - 1, d[2]));
  return t.getUTCMonth() === d[1] - 1 && t.getUTCDate() === d[2] ? d : null;
};
export const seasonOf = ([, m]: Day): Season => (m >= 3 && m <= 5 ? '春' : m >= 6 && m <= 8 ? '夏' : m >= 9 && m <= 11 ? '秋' : '冬');

export function fromHistory(h: History, [y, m, d]: Day, slot: Slot): Moment | null {
  const i = ((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) * 4 + SLOTS.indexOf(slot);
  const [weather, text] = ({ S: ['晴天', '晴'], C: ['陰天', '多雲或陰'], R: ['下雨', '有雨'] } as const)[h.sky[i] ?? '-'] ?? [];
  return weather ? { weather, text: text!, temp: h.temp[i] ?? null, rain: h.rain[i] ?? null, kind: '推算' } : null;
}

/** 日期旁的說明；沒有資料就直說，不以鄰近日期代替 */
export function describe(file: WeatherFile, m: Moment | null | undefined): string {
  if (!m && !file.updated) return '天氣資料尚未接上，天氣請自行選擇';
  if (!m) return '這個時段沒有氣象資料，天氣請自行選擇';
  return [`${m.kind === '推算' ? '模型推算，非觀測' : `氣象署${m.kind}`}：${m.text}`, m.temp !== null && `${Math.round(m.temp)}°C`, m.rain !== null && m.rain > 0 && `雨量 ${m.rain} 毫米`, m.weather === null && '沒有晴或陰的紀錄'].filter(Boolean).join('，');
}

export async function loadWeather(): Promise<WeatherFile> {
  const none: WeatherFile = { station: '', updated: null, days: {} };
  try { const r = await fetch('./data/weather.json'); return r.ok ? await r.json() : none; } catch { return none; }
}

const years = new Map<number, Promise<History | null>>();
/** 選到較早的日期才下載那一年；失敗時下次再試 */
export function loadHistory(year: number): Promise<History | null> {
  let p = years.get(year);
  if (!p) {
    p = fetch(`./data/history/${year}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => { years.delete(year); return null; });
    years.set(year, p);
  }
  return p;
}
