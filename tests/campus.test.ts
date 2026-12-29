import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pending, search, type Campus, linkNotes, elevatorNote } from '../src/data/campus.ts';
import { sunPosition, slotHour, taiwanTime } from '../src/light/sun.ts';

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
  assert.equal(pending(campus).find((g) => g.title.startsWith('電梯'))?.items.length, 3);
});

test('操場低地：綜合大樓正面維持原高，操場側下降，且不影響鄰棟', async () => {
  const { worldRelief, drape } = await import('../src/world/terrain.ts');
  const THREE = await import('three');
  const { terrain } = campus.site, h = worldRelief(terrain), a = (terrain.heading * Math.PI) / 180;
  const local = (x: number, z: number) => h(terrain.origin[0] + x * Math.sin(a) + z * Math.cos(a), -(terrain.origin[1] + x * Math.cos(a) - z * Math.sin(a)));
  assert.equal(Math.abs(local(16, 0)), 0);
  assert.ok(Math.abs(local(-30, 0) + terrain.drop.value) < 1e-6);
  for (const b of campus.buildings) if (!['b3', 'g4'].includes(b.id)) for (const [e, n] of b.footprint) assert.ok(h(e, -n) > -0.05, b.name);
  // 含零面積三角形也要能切完
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 20, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 20, 20, 0, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  assert.ok(drape(g, (x) => Math.sin(x / 3)).getAttribute('position').count > 6);
});

test('綜合大樓：空橋開放、電梯到 1 至 5 樓，且不提及不公開的樓層', () => {
  const b3 = campus.buildings.find((b) => b.id === 'b3')!;
  assert.ok(linkNotes(campus, b3).includes('2 樓空橋與科學樓 3 樓相通。'));
  assert.ok(linkNotes(campus, campus.buildings.find((b) => b.id === 'g4')!).includes('3 樓空橋與綜合大樓 2 樓相通。'));
  assert.deepEqual(search(campus, '科學館').map((h) => h.building.id), ['g4']);
  assert.ok(linkNotes(campus, b3).includes('2 樓空橋與忠孝樓相通。'));
  assert.deepEqual(search(campus, '電梯').filter((h) => h.building.id === 'b3').map((h) => h.room?.floor), [1, 2, 3, 4, 5]);
  assert.ok(!JSON.stringify(b3).includes('地下'));
});

test('是否開放未知的通道標示待確認', () => {
  const unknown: Campus = { ...campus, links: [{ between: ['b3', 'g4'], floors: [2], kind: '空橋', open: { value: null, verified: false, source: null } }] };
  assert.deepEqual(linkNotes(unknown, campus.buildings.find((b) => b.id === 'b3')!), ['2 樓空橋連接科學樓，平時是否開放待確認。']);
  assert.equal(pending(unknown).find((g) => g.title === '通道是否開放')?.items.length, 1);
});
