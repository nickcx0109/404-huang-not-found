import test from 'node:test';
import assert from 'node:assert/strict';
import { ZoneSettings, ZoneSpec } from '../web/js/game/horde/ZoneSettings.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';

const valid = () => ({
  clearedAlive: 2,
  trickle: { maxAlive: 2, interval: 6 },
  list: [{ id: 'a', to: 0.4, groups: ['g1', 'g2'] }, { id: 'b', to: 1, groups: ['g3'] }],
});

test('valid zones become frozen specs that start where the one before ended', () => {
  const settings = new ZoneSettings(valid());
  assert.equal(settings.clearedAlive, 2);
  assert.deepEqual({ ...settings.trickle }, { maxAlive: 2, interval: 6, batch: 1, quietSeconds: 0, perExtraPlayer: { batch: 0, maxAlive: 0 } }, 'a missing batch is one at a time, and the rest is off');
  assert.equal(settings.list.length, 2);
  assert.ok(settings.list[0] instanceof ZoneSpec);
  assert.deepEqual([settings.list[0].from, settings.list[0].to], [0, 0.4]);
  assert.deepEqual([settings.list[1].from, settings.list[1].to], [0.4, 1]);
  assert.deepEqual([...settings.list[0].groups], ['g1', 'g2']);
  assert.ok(Object.isFrozen(settings) && Object.isFrozen(settings.list[0]));
});

test('a trickle batch is kept', () => {
  const data = valid();
  data.trickle = { maxAlive: 20, interval: 6, batch: 10 };
  assert.deepEqual({ ...new ZoneSettings(data).trickle }, { maxAlive: 20, interval: 6, batch: 10, quietSeconds: 0, perExtraPlayer: { batch: 0, maxAlive: 0 } });
});

const bad = [
  ['clearedAlive', d => { d.clearedAlive = -1; }, /horde\.zones\.clearedAlive/],
  ['trickle', d => { delete d.trickle; }, /horde\.zones\.trickle must be an object/],
  ['trickle.maxAlive', d => { d.trickle.maxAlive = 0; }, /trickle\.maxAlive/],
  ['trickle.interval', d => { d.trickle.interval = 0; }, /trickle\.interval/],
  ['trickle.batch zero', d => { d.trickle.batch = 0; }, /trickle\.batch/],
  ['trickle.batch fraction', d => { d.trickle.batch = 2.5; }, /trickle\.batch/],
  ['empty list', d => { d.list = []; }, /list must list at least one zone/],
  ['blank id', d => { d.list[0].id = ' '; }, /list\[0\]\.id/],
  ['duplicate id', d => { d.list[1].id = 'a'; }, /used twice/],
  ['to goes back', d => { d.list[1].to = 0.3; }, /list\[1\]\.to/],
  ['to past 1', d => { d.list[1].to = 1.2; }, /list\[1\]\.to/],
  ['no groups', d => { d.list[0].groups = []; }, /list\[0\]\.groups/],
  ['group in two zones', d => { d.list[1].groups = ['g1']; }, /already in another zone/],
  ['route not covered', d => { d.list[1].to = 0.9; }, /must end at 1/],
];
for (const [name, mutate, message] of bad) {
  test(`a bad zones block is refused with its field path: ${name}`, () => {
    const data = valid();
    mutate(data);
    assert.throws(() => new ZoneSettings(data), message);
  });
}

const HORDE = () => ({
  maxAlive: 6, perExtraPlayer: 2, spawnInterval: 4, minDistance: 18, maxDistance: 50, reclaimDistance: 60,
  fogDistance: 38, viewHalfAngle: 70, maxPathRatio: 2.2, lookAhead: 25,
  directions: { front: 0.6, sides: 0.4, back: 0 }, arcs: { front: 90, back: 180 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
  route: [[0, 8], [0, -100]],
});

test('HordeSettings reads zones when the level has them, and leaves them null otherwise', () => {
  assert.equal(new HordeSettings(HORDE()).zones, null);
  const withZones = new HordeSettings({ ...HORDE(), zones: valid() });
  assert.ok(withZones.zones instanceof ZoneSettings);
  assert.equal(withZones.zones.list.length, 2);
});

test('HordeSettings refuses zones without a route, and a bad zones block with its path', () => {
  const { route, ...noRoute } = HORDE();
  assert.throws(() => new HordeSettings({ ...noRoute, zones: valid() }), /horde\.zones needs horde\.route/);
  assert.throws(() => new HordeSettings({ ...HORDE(), zones: { ...valid(), clearedAlive: -1 } }), /horde\.zones\.clearedAlive/);
});

test('zones must be an object', () => {
  assert.throws(() => new ZoneSettings(null), /horde\.zones must be an object/);
  assert.throws(() => new ZoneSettings([]), /horde\.zones must be an object/);
});
