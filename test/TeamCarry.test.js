import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, seatPlayer, createWeaponCatalog } from '../web/js/game/createSession.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';
import { TeamCarry } from '../web/js/game/TeamCarry.js';
import { CarryOverState } from '../web/js/game/CarryOverState.js';
import { REVIVE_HEALTH } from '../web/js/pickups/ReviveInteraction.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';

const plain = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speedMultiplier: 1 });

function team() {
  const session = createSession(levelFileLoader()('ch2'), { players: [{ id: 'p1', controller: plain() }] });
  const ctx = session.context;
  seatPlayer(ctx, ctx.events, { id: 'p2', name: 'AI 1', controller: plain() });
  seatPlayer(ctx, ctx.events, { id: 'p3', name: 'AI 2', controller: plain() });
  return { session, players: ctx.players };
}

const down = player => player.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: player.id }));

test('floor changes carry everyone as they are, the next chapter carries the fallen too, revived', () => {
  const { players } = team();
  players[1].damageable.health = 40;
  const all = TeamCarry.capture(players);
  assert.deepEqual([...all.keys()], ['p1', 'p2', 'p3']);
  assert.ok(all.get('p2') instanceof CarryOverState);
  assert.equal(all.get('p2').health, 40);
  down(players[2]);
  const arrivals = TeamCarry.capture(players, { newChapter: true });
  assert.deepEqual([...arrivals.keys()], ['p1', 'p2', 'p3']);
  assert.equal(arrivals.get('p3').health, REVIVE_HEALTH);
  assert.equal(arrivals.get('p2').health, 40, 'a standing player keeps their own health');
});

test('a fallen player keeps the rifle, the slot in hand and the rounds; only the health changes', () => {
  const { players } = team();
  const rifle = new Rifle();
  rifle.ammo = 9;
  rifle.reserve = 31;
  players[1].weapons.equip(rifle);
  const before = CarryOverState.capture(players[1]).toJSON();
  down(players[1]);
  const arrival = TeamCarry.capture(players, { newChapter: true }).get('p2').toJSON();
  assert.deepEqual({ ...arrival, health: 0 }, { ...before, health: 0 });
  assert.equal(arrival.health, REVIVE_HEALTH);
  assert.equal(arrival.slots.find(slot => slot?.id === 'rifle').state.ammo, 9);
});

test('a standing player below the revive health keeps it', () => {
  const { players } = team();
  players[0].damageable.health = 15;
  assert.equal(TeamCarry.capture(players, { newChapter: true }).get('p1').health, 15);
});

test('moving between floors still refuses a fallen player (the caller checks canLeave first)', () => {
  const { players } = team();
  down(players[1]);
  assert.throws(() => TeamCarry.capture(players), TypeError);
  assert.throws(() => TeamCarry.capture(players, { newChapter: false }), TypeError);
});

test('chapterArrival of a standing player is the plain capture', () => {
  const { players } = team();
  players[0].damageable.health = 55;
  assert.deepEqual(TeamCarry.chapterArrival(players[0]).toJSON(), CarryOverState.capture(players[0]).toJSON());
});

test('a player whose maximum health is below the revive health arrives at the maximum', () => {
  const { players } = team();
  players[1].damageable.maxHealth = 30;
  down(players[1]);
  const state = TeamCarry.capture(players, { newChapter: true }).get('p2');
  state.applyTo(players[1], id => createWeaponCatalog().create(id));
  assert.equal(players[1].damageable.health, 30);
});
