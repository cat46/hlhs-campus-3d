import { Vector3 } from 'three';
import { Air } from '../src/modes/air.ts';
import { newCode, readCode, readPose, showCode } from '../src/data/pose.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { floorHeight, inside, pending, placeAt, plinth, search, type Campus, type Point, linkNotes, elevatorNote } from '../src/data/campus.ts';
import { describe, fromHistory, parseDay, seasonOf } from '../src/data/weather.ts';
import { classify, fromForecast, fromHourly, fromNow, merge, num } from '../scripts/weather.ts';
import { sunPosition, slotHour, taiwanTime } from '../src/light/sun.ts';

import { laneOutline } from '../src/world/deck.ts';

const campus: Campus = JSON.parse(readFileSync(new URL('../public/data/campus.json', import.meta.url), 'utf8'));
const deg = (r: number) => (r * 180) / Math.PI;

test('資料完整：編號不重複、輪廓可用、樓層合理', () => {
  assert.equal(new Set(campus.buildings.map((b) => b.id)).size, campus.buildings.length);
  for (const b of campus.buildings) {
    assert.ok(b.footprint.length >= 3 && b.footprint.flat().every(Number.isFinite), b.name);
    assert.ok(b.floors.value >= 1, b.name);
    for (const r of b.rooms.value) assert.ok(r.floor === -1 || (r.floor >= 1 && r.floor <= b.floors.value), `${b.name} ${r.name}`);
  }
});
test('標成已核實的資料必須有值和來源', () => {
  for (const b of campus.buildings) for (const f of [b.floors, b.floorHeight, b.entrances, b.stairs, b.rooms])
    if (f.verified) assert.ok(f.value !== null && f.source, b.name);
});
test('宿舍不公開內部用途', () => {
  for (const b of campus.buildings) if (b.zone === 'dorm') assert.equal(b.rooms.value.length, 0, b.name);
});
test('搜尋：203 是班級，在信義樓 1 樓', () => {
  const [hit] = search(campus, '203');
  assert.equal(hit?.building.name, '信義樓');
  assert.equal(hit?.room?.floor, 1);
  assert.equal(search(campus, '教務處')[0]?.building.name, '忠孝樓');
});
test('缺少的樓高會列入待確認', () => {
  assert.ok(pending(campus).find((g) => g.title === '樓層高度')?.items.includes('忠孝樓'));
});
test('太陽位置：夏至接近天頂、冬至約 42.6 度、早晨在東、黃昏在西', () => {
  const { lat, lon } = campus.meta.location;
  const at = (m: number, h: number) => sunPosition(taiwanTime(2026, m, 21, h), lat, lon);
  assert.ok(Math.abs(deg(at(6, slotHour('夏', '正午', lat, lon, 2026)).altitude) - 89.4) < 0.7);
  assert.ok(Math.abs(deg(at(12, slotHour('冬', '正午', lat, lon, 2026)).altitude) - 42.6) < 0.7);
  assert.ok(Math.abs(deg(at(12, 8).azimuth) - 122) < 6);
  assert.ok(Math.abs(slotHour('冬', '黃昏', lat, lon, 2026) + 35 / 60 - 17.2) < 0.15);
});

test('牆面開口互相重疊時會被擋下', async () => {
  const { panel } = await import('../src/world/kit.ts');
  assert.throws(() => panel(10, 3, 0.2, [{ x: 1, y: 1, w: 2, h: 1 }, { x: 2.5, y: 1, w: 2, h: 1 }]));
  assert.doesNotThrow(() => panel(10, 3, 0.2, [{ x: 1, y: 1, w: 2, h: 1 }, { x: 3.5, y: 1, w: 2, h: 1 }]));
});

test('細部模型的每個尺寸都有來源，未實測的不可標為已核實', () => {
  for (const b of campus.buildings) for (const [k, f] of Object.entries(b.detail?.sizes ?? {})) {
    assert.ok(Number.isFinite(f.value) && f.source, `${b.name} ${k}`);
    if (/推估|沿用|OpenStreetMap/.test(f.source!)) assert.equal(f.verified, false, `${b.name} ${k}`);
  }
});

test('搜尋合作社會帶到地下室樓梯', () => {
  const hit = search(campus, '合作社')[0];
  assert.equal(hit?.room?.floor, -1);
  assert.ok(hit?.building.detail?.views.some((v) => v.room === hit.room!.name));
});

test('舊館 3 樓教室可搜尋，1 樓的規劃說明不會被當成合作社', () => {
  assert.deepEqual(search(campus, '國際教育').map((h) => [h.building.id, h.room?.floor]), [['b1', 3]]);
  assert.ok(search(campus, '合作社').every((h) => h.building.id !== 'b1'));
});

test('通道兩端的建築與樓層都存在，且說明正確', () => {
  const at = (id: string) => campus.buildings.find((b) => b.id === id)!;
  for (const l of campus.links) for (const id of l.between) assert.ok(l.floors.every((f) => f >= 1 && f <= at(id).floors.value), `${id} ${l.floors}`);
  assert.ok(linkNotes(campus, at('b9')).includes('1、2、3、4 樓走廊與信義樓相通。'));
  assert.ok(linkNotes(campus, at('b1')).includes('2 樓天橋連接信義樓，平時不開放通行。'));
});

test('和平樓的廁所與電梯可搜尋，無障礙廁所只在 1 樓', () => {
  const floors = (q: string) => search(campus, q).filter((h) => h.building.id === 'b9').map((h) => h.room?.floor);
  assert.deepEqual(floors('電梯'), [1, 2, 3, 4]);
  assert.deepEqual(floors('無障礙'), [1]);
  assert.equal(new Set(floors('廁所')).size, 4);
});

test('五棟有電梯；未知的樓層與搭乘方式列為待確認', () => {
  assert.deepEqual([...new Set(search(campus, '電梯').map((h) => h.building.id))].sort(), ['b3', 'b7', 'b9', 'g3', 'g4']);
  const note = (id: string) => elevatorNote(campus.buildings.find((b) => b.id === id)!);
  assert.equal(note('b9'), '有電梯，停 1、2、3、4 樓，需向總務處借用鑰匙。');
  assert.equal(note('g3'), '有電梯，停靠樓層與搭乘方式待確認。');
  assert.equal(note('b1'), '');
  assert.equal(pending(campus).find((g) => g.title.startsWith('電梯'))?.items.length, 2);
});

test('低地：小操場、體育館與藝能大樓同高，仁愛樓略低，忠孝樓與大門側維持原高', async () => {
  const { worldRelief, drape, reach } = await import('../src/world/terrain.ts');
  const THREE = await import('three');
  const { terrain } = campus.site, h = worldRelief(terrain), a = (terrain.heading * Math.PI) / 180, low = -terrain.drop.value;
  const world = (x: number, z: number) => [terrain.origin[0] + x * Math.sin(a) + z * Math.cos(a), -(terrain.origin[1] + x * Math.cos(a) - z * Math.sin(a))] as const;
  const local = (x: number, z: number) => h(...world(x, z));
  assert.equal(Math.abs(local(16, 0)), 0);
  // 小操場、體育館大門前、體育館東北側門、藝能大樓前
  for (const [x, z] of [[-30, 0], [-60, -10], [-13, 28], [15.5, 53], [-75, 28]] as const) assert.ok(Math.abs(local(x, z) - low) < 0.05, `${x},${z}`);
  // 體育館前往忠孝樓是一路上坡，且坡度走得上去
  for (let x = -10; x < 24; x++) { const rise = local(x + 1, 27) - local(x, 27); assert.ok(rise >= -1e-9 && rise < 0.2, `${x}`); }
  assert.ok(Math.abs(local(24, 26)) < 0.03);
  for (const b of campus.buildings) {
    if (['b5', 's1'].includes(b.id)) assert.equal(b.ground!.value, -terrain.renai.drop, b.name);
    else if (b.ground) { assert.equal(b.ground.value, low, b.name); for (const [e, n] of b.footprint) if (b.id !== 'b6') assert.ok(Math.abs(h(e, -n) - low) < 0.15, b.name); }
    else if (!['b3', 'g4', 'b4', 'b9'].includes(b.id)) for (const [e, n] of b.footprint) assert.ok(h(e, -n) > -0.05, b.name);
  }
  // 體育館與仁愛樓之間的車道：由空橋一路下坡到側門，兩側沒有陡降
  for (let z = 22; z < 52; z++) { const fall = local(16, z) - local(16, z + 1); assert.ok(fall >= -1e-9 && fall < 0.14, `車道 ${z}`); }
  for (let z = 36; z < 70; z++) assert.ok(Math.abs(local(19, z) - local(14, z)) < 0.9, `車道兩側 ${z}`);
  // 有起伏的地方都在細分範圍內
  const near = reach(terrain);
  for (let x = -400; x < 60; x += 4) for (let z = -80; z < 260; z += 4) { const g = Math.abs(local(x + 1, z) - local(x, z)) + Math.abs(local(x, z + 1) - local(x, z)); if (g > 0.01) assert.ok(near(...world(x, z)) < 1.5, `${x},${z}`); }
  // 含零面積三角形也要能切完
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 20, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 20, 20, 0, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  assert.ok(drape(g, (x) => Math.sin(x / 3)).getAttribute('position').count > 6);
});

test('綜合大樓：空橋開放、電梯到 1 至 5 樓，且不提及不公開的樓層', () => {
  const b3 = campus.buildings.find((b) => b.id === 'b3')!;
  assert.ok(linkNotes(campus, b3).includes('2 樓空橋與科學館 3 樓相通。'));
  assert.ok(linkNotes(campus, campus.buildings.find((b) => b.id === 'g4')!).includes('3 樓空橋與綜合大樓 2 樓相通。'));
  assert.deepEqual(search(campus, '科學樓').map((h) => h.building.id), ['g4']);
  assert.ok(linkNotes(campus, b3).includes('2 樓空橋與忠孝樓相通。'));
  assert.deepEqual(search(campus, '電梯').filter((h) => h.building.id === 'b3').map((h) => h.room?.floor), [1, 2, 3, 4, 5]);
  assert.ok(!JSON.stringify(b3).includes('地下'));
});

test('是否開放未知的通道標示待確認', () => {
  const unknown: Campus = { ...campus, links: [{ between: ['b3', 'g4'], floors: [2], kind: '空橋', open: { value: null, verified: false, source: null } }] };
  assert.deepEqual(linkNotes(unknown, campus.buildings.find((b) => b.id === 'b3')!), ['2 樓空橋連接科學館，平時是否開放待確認。']);
  assert.equal(pending(unknown).find((g) => g.title === '通道是否開放')?.items.length, 1);
});

test('日期選擇：無效日期不採用，沒有資料時直接說明', () => {
  assert.deepEqual(parseDay('2026-12-29'), [2026, 12, 29]);
  assert.equal(parseDay('2026-02-30'), null);
  assert.equal(parseDay(''), null);
  assert.equal(seasonOf([2027, 1, 5]), '冬');
  const file = { station: '花蓮', updated: '2026-12-29', days: { '2026-12-28': { 正午: { weather: '下雨' as const, text: '有雨', temp: 18.4, rain: 2.5, kind: '觀測' as const } } } };
  assert.equal(describe(file, file.days['2026-12-28'].正午), '氣象署觀測：有雨，18°C，雨量 2.5 毫米');
  assert.ok(describe(file, null).includes('沒有氣象資料'));
  assert.ok(Math.abs(slotHour([6, 21], '黃昏', 24, 121.6, 2026) - slotHour('夏', '黃昏', 24, 121.6, 2026)) < 1e-9);
});

test('氣象資料：晴陰雨分類、缺測、觀測優先於預報', () => {
  assert.equal(classify('晴時多雲', '正午'), '晴天');
  assert.equal(classify('多雲時陰', '正午'), '陰天');
  assert.equal(classify('多雲午後短暫雷陣雨', '早晨'), '陰天');
  assert.equal(classify('多雲午後短暫雷陣雨', '黃昏'), '下雨');
  assert.equal(classify('-99', '正午'), null);
  assert.equal(num('-99'), null);
  assert.equal(num('T'), 0);
  const obs = (h: string, Precipitation: string, SunshineDuration: string) => ({ DateTime: `2026-12-28T${h}:00:00+08:00`, weatherElements: { AirTemperature: '18.4', Precipitation, SunshineDuration } });
  const hourly = fromHourly({ records: { location: [{ stationObsTimes: { stationObsTime: [obs('08', '0.0', '0.9'), obs('12', '2.5', '0.0'), obs('20', '0.0', '0.0')] } }] } });
  const d = hourly['2026-12-28']!;
  assert.deepEqual([d.早晨?.weather, d.正午?.weather, d.夜晚?.weather, d.黃昏], ['晴天', '下雨', null, undefined]);
  const now = fromNow({ records: { Station: [{ ObsTime: { DateTime: '2026-12-29T08:20:00+08:00' }, WeatherElement: { Weather: '陰', AirTemperature: '17.1' } }] } });
  assert.deepEqual(Object.keys(now['2026-12-29']!), ['早晨']);
  const span = (a: string, b: string, v: object) => ({ StartTime: `${a}:00:00+08:00`, EndTime: `${b}:00:00+08:00`, ElementValue: [v] });
  const forecast = fromForecast({ records: { Locations: [{ Location: [{ LocationName: '花蓮市', WeatherElement: [{ ElementName: '天氣現象', Time: [span('2026-12-29T06', '2026-12-29T18', { Weather: '多雲短暫雨' }), span('2026-12-29T18', '2026-12-30T06', { Weather: '晴' })] }] }] }] } });
  const file = merge({ station: '', updated: null, days: { '2026-12-27': { 早晨: { weather: '晴天', text: '晴', temp: 20, rain: null, kind: '預報' } } } }, { hourly, now, forecast }, new Date('2026-12-29T08:30:00+08:00'));
  assert.equal(file.days['2026-12-27'], undefined);
  const t = file.days['2026-12-29']!;
  assert.deepEqual([t.早晨?.kind, t.早晨?.weather, t.正午?.kind, t.正午?.weather, t.夜晚?.weather], ['觀測', '陰天', '預報', '下雨', '晴天']);
});

test('歷史天氣：每年檔案完整，並標明是推算', () => {
  for (let y = 2017; y <= 2026; y++) {
    const h = JSON.parse(readFileSync(new URL(`../public/data/history/${y}.json`, import.meta.url), 'utf8'));
    const days = y === 2026 ? 334 : y % 4 ? 365 : 366;
    assert.equal(h.sky.length, days * 4, `${y}`);
    assert.ok(h.temp.length === days * 4 && h.rain.length === days * 4);
    assert.ok([...h.sky].filter((c) => c === '-').length === 0, `${y} 有缺`);
    assert.ok(h.temp.every((t: number) => t > 0 && t < 42), `${y} 氣溫`);
  }
  const h = { sky: 'SCR-' + 'CCCC', temp: [20, 21, 22, null, 1, 1, 1, 1], rain: [0, 0, 1.5, 0, 0, 0, 0, 0] };
  assert.equal(describe({ station: '', updated: null, days: {} }, fromHistory(h, [2025, 1, 1], '黃昏')), '模型推算，非觀測：有雨，22°C，雨量 1.5 毫米');
  assert.equal(fromHistory(h, [2025, 1, 1], '夜晚'), null);
  assert.equal(fromHistory(h, [2025, 1, 3], '早晨'), null);
});

test('戶外場地可以直接搜尋', () => {
  const [hit] = search(campus, '排球場');
  assert.equal(hit?.building.detail?.views[hit.place!]?.name, '排球場');
  assert.equal(search(campus, '籃球場').length, 1);
});

test('步行：所在位置與不開放的地方', () => {
  const at = (id: string) => campus.buildings.find((b) => b.id === id)!;
  assert.equal(placeAt(campus, at('b9').center, plinth(at('b9')) + floorHeight(at('b9'))), '和平樓 2 樓');
  assert.equal(placeAt(campus, at('g3').center, -9), '圖資大樓');
  assert.equal(at('x1').open?.value, false);
  assert.deepEqual(at('g4').closedFloors?.value, [5]);
  assert.ok(!JSON.stringify(campus).includes('亞緻'));
});

test('導覽：每一站都有可用的視角或位置，且不提及不公開的內容', () => {
  assert.deepEqual(campus.tours.map((t) => t.name), ['自動巡禮', '新生報到', '家長洽公', '訪客']);
  for (const t of campus.tours) {
    assert.ok(t.source);
    for (const s of t.stops) {
      if (t.kind === 'route') { assert.ok(s.at && t.path!.some((p) => p[0] === s.at![0] && p[1] === s.at![1]), `${t.name} ${s.name} 不在路線上`); continue; }
      if (!s.view) { assert.ok(s.eye && s.look); continue; }
      const b = campus.buildings.find((x) => x.id === s.view![0]);
      assert.ok(b?.detail?.views.some((v) => v.name === s.view![1]), `${s.name} 找不到視角`);
    }
    // 路線不可穿過建築輪廓（門廊除外）
    for (const p of t.path ?? []) assert.ok(!campus.buildings.some((b) => b.id !== 'b4' && inside(p, b.footprint)), `${t.name} 經過建築 ${p}`);
    if (!t.verified && t.kind === 'route') assert.match(t.note ?? '', /草案/);
    assert.doesNotMatch(JSON.stringify(t), /地下|舍監|保全|寢室/);
  }
  assert.ok(pending(campus).some((g) => g.title === '導覽的站點與路線終點'));
});

test('郭子究音樂文化館：四館與故居都能搜尋到，且彼此不重疊', () => {
  const houses = campus.buildings.filter((b) => b.detail?.kind === 'house');
  assert.equal(houses.length, 5);
  assert.equal(search(campus, '音樂文化館').length, 4);
  assert.equal(search(campus, '故居')[0]!.building.id, 'm5');
  for (const a of houses) for (const b of houses) if (a !== b) assert.ok(!a.footprint.some((p) => inside(p, b.footprint)), `${a.name} 與 ${b.name}`);
});

test('車棚：走道範圍在平台前方，沒有其他鋪面、步道或樹木蓋在上面', () => {
  const deck = campus.buildings.find((b) => b.id === 's1')!, d = deck.detail!;
  assert.ok(d.kind === 'deck');
  const lane = laneOutline(deck, d);
  for (const b of campus.buildings) {
    const garden = b.detail && 'garden' in b.detail ? b.detail.garden : undefined;
    if (!garden || !b.detail) continue;
    const a = (b.heading * Math.PI) / 180, [e, n] = b.detail.origin, at = (x: number, z: number): Point => [e + x * Math.sin(a) + z * Math.cos(a), n + x * Math.cos(a) - z * Math.sin(a)];
    for (const [x, z] of garden.trees) assert.ok(!inside(at(x, z), lane), `${b.name} 的樹在走道上`);
    for (const { rect: [x0, z0, x1, z1] } of garden.surfaces) for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) assert.ok(!inside(at(x0 + ((x1 - x0) * i) / 12, z0 + ((z1 - z0) * j) / 12), lane), `${b.name} 的鋪面蓋住走道`);
  }
  for (const p of campus.site.paths) for (const [i, q] of p.line.slice(1).entries()) for (let t = 0; t <= 1; t += 0.1) { const o = p.line[i]!; assert.ok(!inside([o[0] + (q[0] - o[0]) * t, o[1] + (q[1] - o[1]) * t], lane)); }
});

test('輪椅動線：忠孝樓 2 樓由綜合大樓電梯與空橋到達，空橋為開放', () => {
  for (const id of ['b3', 'b4']) assert.ok(campus.buildings.find((b) => b.id === id)!.notes!.some((n) => n.verified && n.value.includes('輪椅') && n.value.includes('空橋到忠孝樓 2 樓')));
  assert.equal(campus.links!.find((l) => l.between.includes('b3') && l.between.includes('b4'))!.open.value, true);
});

test('輪椅動線：信義樓 2 樓以上由和平樓電梯到達，各樓層走廊相通', () => {
  const [xinyi, heping] = ['g1', 'b9'].map((id) => campus.buildings.find((b) => b.id === id)!);
  assert.ok(xinyi!.notes!.some((n) => n.verified && n.value.includes('和平樓的電梯')));
  const link = campus.links!.find((l) => l.between.includes('g1') && l.between.includes('b9'))!;
  assert.equal(link.open.value, true);
  for (const f of [2, 3, 4]) assert.ok(link.floors.includes(f) && heping!.elevator!.floors.value!.includes(f));
});

test('同步觀看：代碼與收到的內容都要檢查', () => {
  assert.match(newCode(), /^[1-9]\d{5}$/);
  assert.equal(readCode(' 123 456 '), '123456');
  assert.equal(readCode('１２３-４５６'), '123456');
  assert.equal(readCode('12345'), null);
  assert.equal(showCode('123456'), '123 456');
  const ok = { n: 1, p: [1, 2, 3], q: [0, 0, 0, 1], near: true, season: '春', slot: '早晨', weather: '晴天', date: '' };
  assert.ok(readPose(ok));
  for (const bad of [null, 'x', { ...ok, p: [1, 2] }, { ...ok, p: [1, 2, NaN] }, { ...ok, p: [1, 9e9, 3] }, { ...ok, q: [0, 0, 0, 0] }, { ...ok, near: 1 }, { ...ok, date: 'x'.repeat(50) }]) assert.equal(readPose(bad), null);
});

test('空中巡禮：從地面起飛、平順繞一圈再降落', () => {
  const at = (x: number, y: number, z: number, yaw: number, stay = 2) => ({ id: '', name: '', text: '', eye: new Vector3(x, y, z), yaw, stay });
  // 順時針四站，最後回到起點上空並降落
  const stops = [at(0, 1.6, 50, 0), at(0, 30, 50, 0), at(-50, 30, 0, -Math.PI / 2), at(0, 30, -50, -Math.PI), at(50, 30, 0, -Math.PI * 1.5), at(0, 30, 50, 0), at(0, 1.6, 50, 0, 0)];
  let begun = 0, landed = 0, turned = 0;
  const air = new Air(stops, () => { begun++; assert.equal(air.shade.material.uniforms.blink!.value, 1); }, () => landed++);
  const dt = 1 / 72, run = (secs: number) => { for (let t = 0; t < secs && !landed; t += dt) {
    const old = air.at.clone(), yaw = air.yaw, up = begun > 0;
    air.update(dt);
    if (!up) continue;
    assert.ok(air.at.distanceTo(old) / dt < 10.5, '飛太快');
    assert.ok(Math.abs(air.yaw - yaw) / dt < 0.21, '轉太快');
    assert.ok(air.yaw - yaw < 1e-9, '方向來回轉');
    turned += yaw - air.yaw;
  } };
  air.start();
  run(2);
  assert.ok(air.at.distanceTo(stops[0]!.eye) < 0.01, '要從地面開始');
  run(300);
  assert.equal(landed, 1);
  assert.ok(Math.abs(turned - Math.PI * 2) < 0.01, '應剛好繞一圈');
  assert.ok(air.at.distanceTo(stops[6]!.eye) < 0.01);
  // 暫停時停在原處
  landed = 0; begun = 0; air.start(); run(8); air.toggle();
  const held = air.at.clone();
  run(20);
  assert.ok(air.at.equals(held));
});

test('校門外的步行範圍彼此相連，宿舍建築不在可進入之列', async () => {
  const { inside, placeAt } = await import('../src/data/campus.ts');
  const { outside, campus: yard } = campus.site, a = (40 * Math.PI) / 180;
  // 沿校舍方向的座標：u 往東北、v 往海側
  const at = (u: number, v: number): [number, number] => [Math.sin(a) * u + Math.cos(a) * v, Math.cos(a) * u - Math.sin(a) * v];
  const path = [[13, -60], [13, -80], [-27, -90], [-30, -130], [-62, -132]] as const;
  path.slice(1).forEach(([u1, v1], i) => {
    const [u0, v0] = path[i]!;
    for (let t = 0; t <= 1; t += 0.02) { const p = at(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t); assert.ok(inside(p, yard) || outside.areas.some((x) => inside(p, x.shape)), `${p}`); }
  });
  assert.equal(placeAt(campus, at(-10, -88), 0), '民權路');
  assert.equal(placeAt(campus, at(-30, -115), 0), '民權七街');
  assert.equal(placeAt(campus, at(-62, -132), 0), '學生宿舍');
});
