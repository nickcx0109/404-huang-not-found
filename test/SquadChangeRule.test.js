import test from 'node:test';
import assert from 'node:assert/strict';
import { SquadChangeRule } from '../web/js/bots/SquadChangeRule.js';
import { createSession } from '../web/js/game/createSession.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';

const calm = { state: 'playing', count: 1, anyoneDown: false };

test('an AI may join while the game runs, under two, with nobody down (G74)', () => {
  assert.equal(SquadChangeRule.canJoin(calm), true);
  assert.equal(SquadChangeRule.canJoin({ ...calm, state: 'wave-break' }), true);
  assert.equal(SquadChangeRule.canJoin({ ...calm, count: 0 }), true);
  for (const state of ['lobby', 'game-over', 'victory']) assert.equal(SquadChangeRule.canJoin({ ...calm, state }), false, state);
  assert.equal(SquadChangeRule.canJoin({ ...calm, count: 2 }), false);
  assert.equal(SquadChangeRule.canJoin({ ...calm, anyoneDown: true }), false);
});

test('an AI may leave while the game runs, if one is there, with nobody down', () => {
  assert.equal(SquadChangeRule.canLeave(calm), true);
  assert.equal(SquadChangeRule.canLeave({ ...calm, count: 2 }), true);
  assert.equal(SquadChangeRule.canLeave({ ...calm, count: 0 }), false);
  for (const state of ['lobby', 'game-over', 'victory']) assert.equal(SquadChangeRule.canLeave({ ...calm, state }), false, state);
  assert.equal(SquadChangeRule.canLeave({ ...calm, anyoneDown: true }), false);
});

test('fromStatus reads the person and the mates for anyone down or pinned', () => {
  const base = { state: 'playing', down: false, pinned: false, mates: [{ down: false, pinned: false }] };
  assert.deepEqual(SquadChangeRule.fromStatus(base), { state: 'playing', count: 1, anyoneDown: false });
  assert.equal(SquadChangeRule.fromStatus({ ...base, down: true }).anyoneDown, true);
  assert.equal(SquadChangeRule.fromStatus({ ...base, pinned: true }).anyoneDown, true);
  assert.equal(SquadChangeRule.fromStatus({ ...base, mates: [{ down: true, pinned: false }] }).anyoneDown, true);
  assert.equal(SquadChangeRule.fromStatus({ ...base, mates: [{ down: false, pinned: true }] }).anyoneDown, true);
  assert.equal(SquadChangeRule.fromStatus({ state: 'lobby' }).count, 0);
});

test('fromSession sees a player who went down', () => {
  const level = levelFileLoader()('ch2');
  const spawn = level.spawns.players[0];
  const session = createSession(level, { players: [{ id: 'a', controller: { x: spawn.x, y: 0, z: spawn.z, yaw: 0 } },
    { id: 'b', controller: { x: spawn.x + 1, y: 0, z: spawn.z, yaw: 0 } }], rng: () => 0.5 });
  try {
    session.start();
    session.update(0.01);
    assert.deepEqual(SquadChangeRule.fromSession(session, 1), { state: session.state, count: 1, anyoneDown: false });
    const b = session.playerById('b');
    b.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'b' }));
    assert.equal(SquadChangeRule.fromSession(session, 1).anyoneDown, true);
  } finally {
    session.dispose();
  }
});
