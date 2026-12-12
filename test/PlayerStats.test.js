import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStats } from '../web/js/game/stats/PlayerStats.js';

const ZERO = { shots: 0, hits: 0, friendlyDamage: 0, rescued: 0 };

test('a new PlayerStats is all zero and has no favourite weapon', () => {
  const stats = new PlayerStats('p1');
  assert.deepEqual(stats.toJSON(), { id: 'p1', kills: 0, revives: 0, downs: 0, weapon: null, ...ZERO });
});

test('the counters add up', () => {
  const stats = new PlayerStats('p1');
  stats.addKill(); stats.addKill(); stats.addKill();
  stats.addRevive();
  stats.addDown(); stats.addDown();
  assert.deepEqual(stats.toJSON(), { id: 'p1', kills: 3, revives: 1, downs: 2, weapon: null, ...ZERO });
});

test('the favourite weapon is the one used most, the first used wins a tie, nameless uses are ignored', () => {
  const stats = new PlayerStats('p1');
  stats.addUse('pistol'); stats.addUse('bat');
  assert.equal(stats.favoriteWeapon, 'pistol', 'tie: the first used');
  stats.addUse('bat');
  assert.equal(stats.favoriteWeapon, 'bat');
  stats.addUse(null); stats.addUse(''); stats.addUse(undefined); stats.addUse(7);
  assert.equal(stats.uses.size, 2);
  for (let i = 0; i < 5; i++) stats.addUse('rifle');
  assert.equal(stats.toJSON().weapon, 'rifle');
});

test('toJSON is plain data that survives JSON', () => {
  const stats = new PlayerStats('p2');
  stats.addUse('katana'); stats.addKill();
  assert.deepEqual(JSON.parse(JSON.stringify(stats)), { id: 'p2', kills: 1, revives: 0, downs: 0, weapon: 'katana', ...ZERO });
});

test('gun shots, hits, friendly damage and rescues count (G124)', () => {
  const stats = new PlayerStats('p1');
  stats.addShot(true); stats.addShot(false); stats.addShot(true);
  stats.addFriendlyDamage(12.5); stats.addFriendlyDamage(0); stats.addFriendlyDamage(-3);
  stats.addFriendlyDamage(NaN); stats.addFriendlyDamage(Infinity); stats.addFriendlyDamage('9');
  stats.addRescued(); stats.addRescued();
  assert.deepEqual(stats.toJSON(), {
    id: 'p1', kills: 0, revives: 0, downs: 0, weapon: null, shots: 3, hits: 2, friendlyDamage: 12.5, rescued: 2,
  });
});

test('add() takes a carried record, an old one without the new counters too; toCarry hands them on', () => {
  const stats = new PlayerStats('p1');
  stats.add({ kills: 2, revives: 1, downs: 1, uses: [['pistol', 4]] });
  assert.deepEqual(stats.toCarry(), {
    id: 'p1', kills: 2, revives: 1, downs: 1, uses: [['pistol', 4]], ...ZERO,
  });
  stats.add({ kills: 1, revives: 0, downs: 0, uses: [['pistol', 1]], shots: 10, hits: 6, friendlyDamage: 2.5, rescued: 1 });
  stats.addShot(true);
  assert.deepEqual(stats.toCarry(), {
    id: 'p1', kills: 3, revives: 1, downs: 1, uses: [['pistol', 5]], shots: 11, hits: 7, friendlyDamage: 2.5, rescued: 1,
  });
});
