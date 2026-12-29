import type { Season, Slot } from '../light/sun.ts';
import type { Weather } from '../light/daylight.ts';

/** 某一時段的天氣；kind 區分實測與預報。weather 為 null 表示只知道沒下雨，不知道晴或陰 */
export interface Moment { weather: Weather | null; text: string; temp: number | null; rain: number | null; kind: '觀測' | '預報' }
export interface WeatherFile { station: string; updated: string | null; days: Record<string, Partial<Record<Slot, Moment>>> }
export type Day = [year: number, month: number, day: number];

export const parseDay = (text: string): Day | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const d: Day = [Number(m[1]), Number(m[2]), Number(m[3])], t = new Date(Date.UTC(d[0], d[1] - 1, d[2]));
  return t.getUTCMonth() === d[1] - 1 && t.getUTCDate() === d[2] ? d : null;
};
export const seasonOf = ([, m]: Day): Season => (m >= 3 && m <= 5 ? '春' : m >= 6 && m <= 8 ? '夏' : m >= 9 && m <= 11 ? '秋' : '冬');

/** 日期旁的說明；沒有資料就直說，不以鄰近日期代替 */
export function describe(file: WeatherFile, date: string, slot: Slot): string {
  const m = file.days[date]?.[slot];
  if (!file.updated) return '天氣資料尚未接上，天氣請自行選擇';
  if (!m) return '這個時段沒有氣象資料，天氣請自行選擇';
  return [`氣象署${m.kind}：${m.text}`, m.temp !== null && `${Math.round(m.temp)}°C`, m.rain !== null && m.rain > 0 && `雨量 ${m.rain} 毫米`, m.weather === null && '沒有晴或陰的紀錄'].filter(Boolean).join('，');
}

export async function loadWeather(): Promise<WeatherFile> {
  const none: WeatherFile = { station: '', updated: null, days: {} };
  try { const r = await fetch('./data/weather.json'); return r.ok ? await r.json() : none; } catch { return none; }
}
