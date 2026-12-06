import test from 'node:test';
import assert from 'node:assert/strict';
import { ZoneSettings, ZoneSpec } from '../web/js/game/horde/ZoneSettings.js';

const valid = () => ({
  clearedAlive: 2,
  trickle: { maxAlive: 2, interval: 6 },
  list: [{ id: 'a', to: 0.4, groups: ['g1', 'g2'] }, { id: 'b', to: 1, groups: ['g3'] }],
});

test('valid zones become frozen specs that start where the one before ended', () => {
  const settings = new ZoneSettings(valid());
  assert.equal(settings.clearedAlive, 2);
  assert.deepEqual({ ...settings.trickle }, { maxAlive: 2, interval: 6 });
  assert.equal(settings.list.length, 2);
  assert.ok(settings.list[0] instanceof ZoneSpec);
  assert.deepEqual([settings.list[0].from, settings.list[0].to], [0, 0.4]);
  assert.deepEqual([settings.list[1].from, settings.list[1].to], [0.4, 1]);
  assert.deepEqual([...settings.list[0].groups], ['g1', 'g2']);
  assert.ok(Object.isFrozen(settings) && Object.isFrozen(settings.list[0]));
});

const bad = [
  ['clearedAlive', d => { d.clearedAlive = -1; }, /horde\.zones\.clearedAlive/],
  ['trickle', d => { delete d.trickle; }, /horde\.zones\.trickle must be an object/],
  ['trickle.maxAlive', d => { d.trickle.maxAlive = 0; }, /trickle\.maxAlive/],
  ['trickle.interval', d => { d.trickle.interval = 0; }, /trickle\.interval/],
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

test('zones must be an object', () => {
  assert.throws(() => new ZoneSettings(null), /horde\.zones must be an object/);
  assert.throws(() => new ZoneSettings([]), /horde\.zones must be an object/);
});
