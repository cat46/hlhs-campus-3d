/**
 * 一次性整理 2017 年起的歷史天氣（Open-Meteo 再分析，模型推算，非觀測），每年存成一個小檔。
 * 用法：node scripts/history.ts 2017 2026-11-30。資料授權 CC BY 4.0，須標示 Open-Meteo。
 * 門檻以 2026 年 11 月 28 日至 12 月 28 日氣象署花蓮站觀測比對後選定：雨量 1 毫米、雲量 40%。
 * 不收 2017 年以前：當時只有 25 公里網格的 ERA5，同期比對時降雨多半誤報，會誤導使用者。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { SLOTS } from '../src/light/sun.ts';
import { hourOf } from './weather.ts';
import type { History } from '../src/data/weather.ts';

const first = Number(process.argv[2]), end = process.argv[3]!, last = Number(end.slice(0, 4)), OUT = 'public/data/history';
mkdirSync(OUT, { recursive: true });
const DAY = 864e5, WET = 1, iso = (t: number) => new Date(t).toISOString().slice(0, 10);
for (let from = first; from <= last; from += 8) {
  const to = Math.min(from + 7, last);
  const query = new URLSearchParams({ latitude: '23.98', longitude: '121.61', hourly: 'temperature_2m,precipitation,cloud_cover', timezone: 'GMT', start_date: `${from}-01-01`, end_date: to === last ? end : `${to}-12-31` });
  const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${query}`, { signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(`${from}：HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  const h = (await r.json()).hourly, base = Date.UTC(from, 0, 1);
  for (let y = from; y <= to; y++) {
    const file: History = { sky: '', temp: [], rain: [] };
    for (let t = Date.UTC(y, 0, 1); iso(t) <= (y === last ? end : `${y}-12-31`); t += DAY) for (const slot of SLOTS) {
      // 陣列為世界時，臺灣時間早 8 小時
      const i = (t - base) / 36e5 + hourOf(iso(t), slot) - 8, cloud = h.cloud_cover[i], rain = h.precipitation[i], temp = h.temperature_2m[i];
      const known = cloud != null && rain != null && temp != null;
      file.sky += !known ? '-' : rain >= WET ? 'R' : cloud < 40 ? 'S' : 'C';
      file.temp.push(known ? Math.round(temp) : null);
      file.rain.push(known && rain >= WET ? rain : 0);
    }
    writeFileSync(`${OUT}/${y}.json`, JSON.stringify(file) + '\n');
  }
  console.log(`${from}–${to}`);
  if (to < last) await new Promise((ok) => setTimeout(ok, 30000));
}
