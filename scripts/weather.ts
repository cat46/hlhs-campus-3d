/**
 * 由 GitHub Actions 定時執行：抓氣象署花蓮站觀測與花蓮市預報，併入累積檔。
 * 用法：CWA_KEY=… node scripts/weather.ts <累積檔路徑>。授權碼只放在 GitHub Secrets，不寫入網站與紀錄。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SLOTS, slotHour, type Slot } from '../src/light/sun.ts';
import { parseDay, type Moment, type WeatherFile } from '../src/data/weather.ts';
import type { Weather } from '../src/light/daylight.ts';

const STATION = '466990', TOWN = '花蓮市', LAT = 23.98, LON = 121.61;
type Any = any;

/** 氣象署以負值或文字代表缺測；T 為雨跡（不足 0.1 毫米） */
export const num = (v: unknown): number | null => {
  if (v === 'T') return 0;
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > -90 ? n : null;
};

/** 氣象署天氣描述歸成三種畫面。「午後雷陣雨」不算在早晨 */
export function classify(text: string, slot: Slot): Weather | null {
  const t = slot === '早晨' ? text.split('午後')[0] : text;
  if (t.includes('雨')) return '下雨';
  if (t.includes('晴')) return '晴天';
  return /陰|多雲|霧|霾/.test(t) ? '陰天' : null;
}

/** 某日某時段最接近的整點 */
export const hourOf = (date: string, slot: Slot): number => {
  const [y, m, d] = parseDay(date)!;
  return Math.round(slotHour([m, d], slot, LAT, LON, y));
};
const stamp = (t: unknown) => { const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2})/.exec(String(t)); return m ? { date: m[1]!, hour: Number(m[2]) } : null; };
const taiwan = (now: Date) => { const t = new Date(now.getTime() + 8 * 36e5); return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() + t.getUTCMinutes() / 60 }; };
type Days = WeatherFile['days'];
const put = (days: Days, date: string, slot: Slot, m: Moment) => { (days[date] ??= {})[slot] = m; };

/** 逐時觀測的原始紀錄；查詢接口與整份檔案的外層不同，整份檔案含全部測站 */
export function hours(json: Any): Any[] {
  const places = json?.records?.location ?? json?.cwaopendata?.resources?.resource?.data?.surfaceObs?.location ?? [];
  return places.filter((p: Any) => (p?.station?.StationID ?? STATION) === STATION).flatMap((p: Any) => p?.stationObsTimes?.stationObsTime ?? []);
}

/** 30 天逐時觀測。沒有天空狀況欄位：有雨看雨量，白天以日照時數分晴陰，黃昏與夜晚不猜 */
export function fromHourly(json: Any): Days {
  const days: Days = {};
  for (const o of hours(json)) {
    const at = stamp(o.DateTime), w = o.weatherElements ?? {};
    if (!at) continue;
    for (const slot of SLOTS) {
      if (hourOf(at.date, slot) !== at.hour) continue;
      const rain = num(w.Precipitation), sun = num(w.SunshineDuration), temp = num(w.AirTemperature);
      if (rain === null) continue;
      const day = slot === '早晨' || slot === '正午';
      const weather: Weather | null = rain > 0 ? '下雨' : day && sun !== null ? (sun >= 0.5 ? '晴天' : '陰天') : null;
      put(days, at.date, slot, { weather, text: rain > 0 ? '有雨' : day && sun !== null ? `無雨，該小時日照 ${sun} 小時` : '無雨', temp, rain, kind: '觀測' });
    }
  }
  return days;
}

/** 目前天氣，有氣象署的天氣描述；只在離時段 1.5 小時內採用 */
export function fromNow(json: Any): Days {
  const days: Days = {};
  for (const s of json?.records?.Station ?? []) {
    const raw = String(s?.ObsTime?.DateTime ?? ''), at = stamp(raw), w = s?.WeatherElement ?? {}, text = String(w.Weather ?? '');
    if (!at) continue;
    const hour = at.hour + Number(raw.slice(14, 16) || 0) / 60;
    for (const slot of SLOTS) {
      const weather = classify(text, slot);
      // 這裡的雨量是當日累積，不是當時的雨量，所以不採用
      if (weather && Math.abs(hourOf(at.date, slot) - hour) <= 1.5) put(days, at.date, slot, { weather, text, temp: num(w.AirTemperature), rain: null, kind: '觀測' });
    }
  }
  return days;
}

/** 未來 1 週預報，每段 12 小時 */
export function fromForecast(json: Any): Days {
  const days: Days = {};
  const town = (json?.records?.Locations ?? []).flatMap((l: Any) => l.Location ?? []).find((l: Any) => l.LocationName === TOWN);
  const times = (name: string): Any[] => (town?.WeatherElement ?? []).find((e: Any) => e.ElementName === name)?.Time ?? [];
  const covers = (t: Any, at: number) => Date.parse(t.StartTime) <= at && at < Date.parse(t.EndTime);
  const dates = new Set(times('天氣現象').flatMap((t) => [stamp(t.StartTime)?.date, stamp(t.EndTime)?.date]).filter((d): d is string => !!d));
  for (const date of dates) for (const slot of SLOTS) {
    const at = Date.parse(`${date}T${String(hourOf(date, slot)).padStart(2, '0')}:00:00+08:00`);
    const text = times('天氣現象').find((t) => covers(t, at))?.ElementValue?.[0]?.Weather;
    const weather = text ? classify(text, slot) : null;
    if (weather) put(days, date, slot, { weather, text, temp: num(times('平均溫度').find((t) => covers(t, at))?.ElementValue?.[0]?.Temperature), rain: null, kind: '預報' });
  }
  return days;
}

/** 觀測優先於預報；有天空描述的觀測優先於只有雨量的觀測；過去的預報不留 */
export function merge(old: WeatherFile, got: { hourly?: Days; now?: Days; forecast?: Days }, time: Date): WeatherFile {
  const { date: today, hour } = taiwan(time), days: Days = {};
  const each = (from: Days | undefined, keep: (date: string, slot: Slot, m: Moment) => boolean) => {
    for (const [date, slots] of Object.entries(from ?? {})) for (const slot of SLOTS) { const m = slots[slot]; if (m && keep(date, slot, m)) put(days, date, slot, m); }
  };
  const ahead = (date: string, slot: Slot) => date > today || (date === today && hourOf(date, slot) > hour);
  const fresh = Object.keys(got.forecast ?? {}).length > 0;
  each(old.days, (d, s, m) => m.kind === '觀測' || (!fresh && ahead(d, s)));
  each(got.forecast, ahead);
  each(got.hourly, (d, s) => { const m = days[d]?.[s]; return !m || m.kind === '預報' || m.weather === null; });
  each(got.now, () => true);
  return { station: '花蓮氣象站', updated: time.toISOString(), days: Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

async function main(path: string) {
  const key = process.env.CWA_KEY;
  if (!key) return console.log('沒有設定 CWA_KEY，略過氣象資料');
  const get = async (name: string, id: string, query: Record<string, string>, read: (j: Any) => Days, api = 'api/v1/rest/datastore'): Promise<Days | undefined> => {
    try {
      const r = await fetch(`https://opendata.cwa.gov.tw/${api}/${id}?${new URLSearchParams({ Authorization: key, format: 'JSON', ...query })}`, { signal: AbortSignal.timeout(40000) });
      if (!r.ok) { console.log(`::warning::${name} 失敗，HTTP ${r.status}`); return undefined; }
      const json = await r.json(), days = read(json), n = Object.keys(days).length;
      console.log(`${name}：${n} 天`);
      if (!n) console.log(`::warning::${name} 沒有可用資料`, JSON.stringify(json.records ?? json).slice(0, 1500));
      return days;
    } catch (e) { console.log(`::warning::${name} 失敗，${(e as Error).name}`); return undefined; }
  };
  const range = (j: Any) => {
    const h = hours(j);
    console.log(`逐時紀錄 ${h.length} 筆，${h[0]?.DateTime} 至 ${h.at(-1)?.DateTime}`);
    return fromHourly(j);
  };
  const month = async () => {
    const from = taiwan(new Date(Date.now() - 31 * 864e5)).date;
    const some = await get('30 天觀測', 'C-B0024-001', { StationID: STATION, DataType: 'stationObsTimes', timeFrom: `${from}T00:00:00` }, range);
    if (some && Object.keys(some).length >= 20) return some;
    const all = await get('30 天觀測整份檔案', 'C-B0024-001', { downloadType: 'WEB' }, range, 'fileapi/v1/opendataapi');
    return { ...some, ...all };
  };
  const [hourly, now, forecast] = await Promise.all([
    month(),
    get('目前天氣', 'O-A0003-001', { StationId: STATION }, fromNow),
    get('1 週預報', 'F-D0047-043', { LocationName: TOWN }, fromForecast),
  ]);
  if (!hourly && !now && !forecast) return;
  const old: WeatherFile = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { station: '', updated: null, days: {} };
  const file = merge(old, { hourly, now, forecast }, new Date());
  writeFileSync(path, JSON.stringify(file) + '\n');
  const dates = Object.keys(file.days);
  console.log(`共 ${dates.length} 天，${dates[0]} 至 ${dates.at(-1)}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? 'public/data/weather.json');
