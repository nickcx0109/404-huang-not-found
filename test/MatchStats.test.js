import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { MatchStats } from '../web/js/game/stats/MatchStats.js';

const fire = (events, ownerId, weaponId) => events.emit(EVENTS.WEAPON_FIRED, { ownerId, weaponId, ammo: 1, reserve: 1, hit: null });

test('MatchStats counts what each player does from the events', () => {
  const events = new EventBus();
  const stats = new MatchStats(events);
  fire(events, 'p1', 'pistol'); fire(events, 'p1', 'pistol'); fire(events, 'p1', 'bat');
  fire(events, 'p2', 'rifle');
  events.emit(EVENTS.KILL_RECORDED, { killerId: 'p1', weaponId: 'pistol', enemyId: 'z1' });
  events.emit(EVENTS.KILL_RECORDED, { killerId: 'p1', weaponId: 'bat', enemyId: 'z2' });
  events.emit(EVENTS.KILL_RECORDED, { killerId: 'p2', weaponId: null, enemyId: 'z3' });
  events.emit(EVENTS.PLAYER_DOWNED, { ownerId: 'p2' });
  events.emit(EVENTS.PLAYER_REVIVED, { ownerId: 'p1', targetId: 'p2' });
  assert.deepEqual(stats.rows(['p1', 'p2']), [
    { id: 'p1', kills: 2, revives: 1, downs: 0, weapon: 'pistol' },
    { id: 'p2', kills: 1, revives: 0, downs: 1, weapon: 'rifle' },
  ]);
  stats.dispose();
});

test('rows follow the ids asked for: a player who did nothing is a zero row', () => {
  const events = new EventBus();
  const stats = new MatchStats(events);
  fire(events, 'p3', 'pistol');
  assert.deepEqual(stats.rows(['p2', 'p3']), [
    { id: 'p2', kills: 0, revives: 0, downs: 0, weapon: null },
    { id: 'p3', kills: 0, revives: 0, downs: 0, weapon: 'pistol' },
  ]);
  assert.deepEqual(stats.rows([]), []);
  stats.dispose();
});

test('isPlayer keeps zombies and effects out of the table', () => {
  const events = new EventBus();
  const stats = new MatchStats(events, { isPlayer: id => id.startsWith('p') });
  fire(events, 'zombie-3', 'claw');
  events.emit(EVENTS.PLAYER_DOWNED, { ownerId: 'zombie-3' });
  fire(events, 'p1', 'pistol');
  assert.deepEqual([...stats.players.keys()], ['p1']);
  assert.equal(stats.rows(['zombie-3'])[0].weapon, null);
  stats.dispose();
});

test('dispose stops listening and forgets the counts', () => {
  const events = new EventBus();
  const stats = new MatchStats(events);
  fire(events, 'p1', 'pistol');
  stats.dispose();
  fire(events, 'p1', 'pistol');
  events.emit(EVENTS.KILL_RECORDED, { killerId: 'p1', weaponId: null, enemyId: 'z' });
  assert.equal(stats.players.size, 0);
  assert.equal(stats.rows(['p1'])[0].kills, 0);
});
