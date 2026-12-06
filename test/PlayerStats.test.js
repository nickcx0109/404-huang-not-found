import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStats } from '../web/js/game/stats/PlayerStats.js';

test('a new PlayerStats is all zero and has no favourite weapon', () => {
  const stats = new PlayerStats('p1');
  assert.deepEqual(stats.toJSON(), { id: 'p1', kills: 0, revives: 0, downs: 0, weapon: null });
});

test('the counters add up', () => {
  const stats = new PlayerStats('p1');
  stats.addKill(); stats.addKill(); stats.addKill();
  stats.addRevive();
  stats.addDown(); stats.addDown();
  assert.deepEqual(stats.toJSON(), { id: 'p1', kills: 3, revives: 1, downs: 2, weapon: null });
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
  assert.deepEqual(JSON.parse(JSON.stringify(stats)), { id: 'p2', kills: 1, revives: 0, downs: 0, weapon: 'katana' });
});
