import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { StreamSettings } from '../web/js/game/StreamSettings.js';
import { AmbushSettings } from '../web/js/game/horde/AmbushSettings.js';

const level = name => JSON.parse(readFileSync(new URL(`../web/levels/${name}.json`, import.meta.url), 'utf8'));
const share = (types, kind) => types[kind] / Object.values(types).reduce((a, b) => a + b, 0);

test('chapter 1 mixes a few Pouncers into its trickle: rare, but there', () => {
  const horde = new HordeSettings(level('ch1').horde);
  assert.ok(horde.types.pouncer > 0);
  assert.ok(share(horde.types, 'pouncer') <= 0.05, 'rare: ' + share(horde.types, 'pouncer'));
  assert.ok(horde.types.pouncer < horde.types.exploder, 'rarer than an exploder');
});

test('chapter 1 keeps Pouncers out of the opening stretch of the road', () => {
  const horde = new HordeSettings(level('ch1').horde);
  const [first, second, later] = horde.ramp;
  assert.equal(first.types.pouncer, 0);
  assert.equal(second.types.pouncer, 0);
  assert.equal(later.types.pouncer, 1);
});

test('chapter 1\'s last fixed group before the car may hold a Pouncer, the earlier ones none', () => {
  const ambush = new AmbushSettings(level('ch1').ambush, new HordeSettings(level('ch1').horde));
  const withPouncer = ambush.groups.filter(group => group.types?.pouncer > 0).map(group => group.id);
  assert.deepEqual(withPouncer, ['bend']);
});

test('chapter 2 mixes a few Pouncers into its stream', () => {
  const stream = new StreamSettings(level('ch2').stream);
  assert.ok(stream.types.pouncer > 0);
  assert.ok(stream.types.pouncer / stream.totalWeight <= 0.05);
});

test('chapter 3 has no Pouncers: neither floor, and the roof boss fight owns its spawning', () => {
  for (const name of ['ch3', 'ch3_2f']) assert.equal(new StreamSettings(level(name).stream).types.pouncer, 0, name);
  const roof = level('ch3_roof');
  assert.equal(JSON.stringify(roof).includes('pouncer'), false);
});

test('the other chapters\' mixes are unchanged but for the Pouncer', () => {
  const ch2 = new StreamSettings(level('ch2').stream).types;
  assert.deepEqual({ ...ch2, pouncer: 0 }, { walker: 60, runner: 28, tank: 4, exploder: 8, pouncer: 0 });
});
