import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { MatchStats } from '../web/js/game/stats/MatchStats.js';

const ZERO = { shots: 0, hits: 0, friendlyDamage: 0, rescued: 0 };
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
    { id: 'p1', kills: 2, revives: 1, downs: 0, weapon: 'pistol', ...ZERO, shots: 3 },
    { id: 'p2', kills: 1, revives: 0, downs: 1, weapon: 'rifle', ...ZERO, shots: 1, rescued: 1 },
  ]);
  stats.dispose();
});

test('rows follow the ids asked for: a player who did nothing is a zero row', () => {
  const events = new EventBus();
  const stats = new MatchStats(events);
  fire(events, 'p3', 'pistol');
  assert.deepEqual(stats.rows(['p2', 'p3']), [
    { id: 'p2', kills: 0, revives: 0, downs: 0, weapon: null, ...ZERO },
    { id: 'p3', kills: 0, revives: 0, downs: 0, weapon: 'pistol', ...ZERO, shots: 1 },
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

const WEAPON = { ownerId: 'p1', weaponId: 'pistol', ammo: 5, reserve: 10 };
const isPlayer = id => id.startsWith('p');

test('a gun pull is one shot; it is a hit only when it struck a zombie (G124)', () => {
  const events = new EventBus();
  const stats = new MatchStats(events, { isPlayer });
  events.emit(EVENTS.WEAPON_FIRED, { ...WEAPON, hit: null });
  events.emit(EVENTS.WEAPON_FIRED, { ...WEAPON, hit: { targetId: 'z1', hitPart: 'head', distance: 3 } });
  events.emit(EVENTS.WEAPON_FIRED, { ...WEAPON, hit: { targetId: 'p2', hitPart: 'body', distance: 3 } });
  events.emit(EVENTS.WEAPON_FIRED, { ...WEAPON, hit: { targetId: 'b1', hitPart: 'object', distance: 3 } });
  events.emit(EVENTS.WEAPON_FIRED, { ...WEAPON, weaponId: 'sniper', hit: {
    targetId: 'z1', hitPart: 'body', hits: [{ targetId: 'p2', hitPart: 'body' }, { targetId: 'z1', hitPart: 'body' }, { targetId: 'z2', hitPart: 'head' }],
  } });
  const [row] = stats.rows(['p1']);
  assert.equal(row.shots, 5);
  assert.equal(row.hits, 2, 'the zombie hit and the piercing shot; not the teammate or the barrel');
  assert.equal(stats.players.get('p1').uses.get('pistol'), 4);
  stats.dispose();
});

test('melee swings and carried items are counted as uses, not as shots (G124)', () => {
  const events = new EventBus();
  const stats = new MatchStats(events, { isPlayer });
  const hit = { targetId: 'z1', hitPart: 'body', distance: 1 };
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId: 'katana', ammo: null, reserve: null, hit });
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId: 'grenade', ammo: null, reserve: null, count: 1, hit: null });
  const [row] = stats.rows(['p1']);
  assert.equal(row.shots, 0);
  assert.equal(row.hits, 0);
  assert.equal(stats.players.get('p1').uses.size, 2);
  stats.dispose();
});

test('health taken from a teammate is friendly damage; self damage and zombie damage are not (G124)', () => {
  const events = new EventBus();
  const stats = new MatchStats(events, { isPlayer });
  const hurt = (entityId, sourceId, amount) => events.emit(EVENTS.ENTITY_DAMAGED, { entity: { id: entityId }, info: { sourceId }, amount, health: 50 });
  hurt('p1', 'p2', 12.5);
  hurt('p1', 'p2', 2.5);
  hurt('p1', 'p1', 40);
  hurt('z1', 'p2', 30);
  hurt('p1', 'z1', 30);
  hurt('p1', undefined, 30);
  const rows = stats.rows(['p1', 'p2']);
  assert.equal(rows[1].friendlyDamage, 15);
  assert.equal(rows[0].friendlyDamage, 0);
  stats.dispose();
});

test('a revive counts for the rescuer and as rescued for the revived (G124)', () => {
  const events = new EventBus();
  const stats = new MatchStats(events, { isPlayer });
  events.emit(EVENTS.PLAYER_REVIVED, { ownerId: 'p1', targetId: 'p2' });
  const rows = stats.rows(['p1', 'p2']);
  assert.deepEqual([rows[0].revives, rows[0].rescued, rows[1].revives, rows[1].rescued], [1, 0, 0, 1]);
  stats.dispose();
});
