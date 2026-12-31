import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Air, type AirStop } from '../src/modes/air.ts';

const at = [[0, 2, 0], [0, 25, 0], [60, 25, 0], [60, 25, 60], [0, 25, 60], [0, 25, 0], [0, 2, 0]] as const;
const stops: AirStop[] = at.map((p, i) => ({ id: `s${i}`, name: `${i}`, text: '', eye: new Vector3(...p), yaw: 0, stay: 8 }));
const run = (air: Air, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) air.update(1 / 60); };
/** 飛到停下來為止 */
const settle = (air: Air) => { for (let i = 0; i < 6000 && air.moving; i++) air.update(1 / 60); };

test('空中巡禮可以回上一站，途中也可以折返', () => {
  let landed = 0;
  const air = new Air(stops, () => {}, () => landed++);
  air.start();
  run(air, 1);
  assert.equal(air.can(-1), false);
  air.hop(-1);
  assert.equal(air.index, 0, '還沒起飛時沒有上一站');
  air.hop(1); settle(air);
  air.hop(-1);
  assert.equal(air.index, 1);
  assert.equal(air.moving, false, '第一站按上一站不動');
  air.hop(1); settle(air); air.hop(1); settle(air);
  assert.equal(air.index, 3);
  air.hop(-1); settle(air);
  assert.ok(air.index === 2 && air.at.distanceTo(stops[2]!.eye) < 0.01);
  air.hop(1); run(air, 3);
  assert.ok(air.moving);
  air.hop(-1); settle(air);
  assert.ok(air.index === 2 && air.at.distanceTo(stops[2]!.eye) < 0.01, '途中折返回到剛才那一站');
  for (let i = 0; i < 4; i++) { air.hop(1); settle(air); }
  assert.equal(landed, 1);
  assert.equal(air.can(1), false);
});
