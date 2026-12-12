import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { PLAYER_BODY } from '../web/js/player/PlayerBody.js';

function fixture() {
  const events = new EventBus();
  const ctx = new GameContext({ events });
  const calls = [];
  const gun = {
    holdsOwnerStill: false,
    fire() { calls.push('fire'); },
    reload() { calls.push('reload'); },
    secondary() { calls.push('secondary'); },
  };
  const weapons = { current: gun, update() {}, cancelReloads() {}, switchTo() { calls.push('switch'); }, cycle() { calls.push('cycle'); } };
  const a = new CombatPlayer('a', { x: 0, z: 0 }, events, weapons);
  const b = new CombatPlayer('b', { x: 1, z: 0 }, events);
  ctx.players.push(a, b);
  const session = new GameSession(ctx, { factory: { dispose() {} }, director: {
    remaining: 1, start() {}, update() {}, nextSpawn() { return false; },
  } });
  session.start();
  session.update(0);
  return { ctx, a, b, session, calls };
}

const holder = () => ({ id: 'enemy-1', active: true, damageable: { alive: true } });

test('a pinned player can shoot, reload, switch and use a secondary', () => {
  const { ctx, a, calls } = fixture();
  ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'a' });
  assert.deepEqual(calls, ['fire']);
  a.pinBy(holder(), 0, 4);
  ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'a' });
  ctx.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId: 'a' });
  ctx.events.emit(EVENTS.SECONDARY_REQUESTED, { ownerId: 'a' });
  ctx.events.emit(EVENTS.SWITCH_REQUESTED, { ownerId: 'a', index: 1 });
  ctx.events.emit(EVENTS.CYCLE_REQUESTED, { ownerId: 'a', step: 1 });
  assert.deepEqual(calls, ['fire', 'fire', 'reload', 'secondary', 'switch', 'cycle']);
  a.releasePin(1);
  ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'a' });
  assert.deepEqual(calls.at(-1), 'fire');
});

test('a pinned player holding a carried item cannot use it, but can still switch away', () => {
  const { ctx, a, calls } = fixture();
  const item = { ...a.weapons.current, usableWhilePinned: false };
  a.weapons.current = item;
  a.pinBy(holder(), 0, 4);
  ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'a' });
  ctx.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId: 'a' });
  ctx.events.emit(EVENTS.SECONDARY_REQUESTED, { ownerId: 'a' });
  assert.deepEqual(calls, []);
  ctx.events.emit(EVENTS.SWITCH_REQUESTED, { ownerId: 'a', index: 1 });
  ctx.events.emit(EVENTS.CYCLE_REQUESTED, { ownerId: 'a', step: 1 });
  assert.deepEqual(calls, ['switch', 'cycle']);
});

test('a downed player may do none of the weapon things', () => {
  const { ctx, b, calls } = fixture();
  b.damageable.takeDamage(new DamageInfo({ amount: 100, sourceId: 'x', targetId: 'b' }));
  b.weapons = { current: { fire() { calls.push('fire'); } }, update() {}, switchTo() { calls.push('switch'); } };
  ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'b' });
  ctx.events.emit(EVENTS.SWITCH_REQUESTED, { ownerId: 'b', index: 1 });
  assert.deepEqual(calls, []);
});

test('a pinned player cannot walk, and the free one next to them still can', () => {
  const { a, b, session } = fixture();
  a.pinBy(holder(), 0, 4);
  assert.equal(session.isRooted('a'), true);
  assert.equal(session.isRooted('b'), false);
  a.releasePin();
  assert.equal(session.isRooted('a'), false);
});

test('a pinned player cannot take items, and cannot revive a downed teammate', () => {
  const { a, b, session } = fixture();
  b.damageable.takeDamage(new DamageInfo({ amount: 100, sourceId: 'x', targetId: 'b' }));
  assert.equal(session.pickUp('a'), true, 'a free player reaches the downed teammate');
  a.pinBy(holder(), 0, 4);
  assert.equal(session.pickUp('a'), false);
  assert.equal(session.revives.targetFor(a), null);
});

test('being pinned ends when the player is downed: the holder is let go of', () => {
  const { a, session } = fixture();
  a.pinBy(holder(), 0, 4);
  a.damageable.takeDamage(new DamageInfo({ amount: 100, sourceId: 'x', targetId: 'a' }));
  assert.equal(a.pinned, false);
  assert.equal(session.isRooted('a'), true, 'still rooted: downed');
});

test('the eye is 1.7 m up standing, 0.3 m up pinned or downed, and back to 1.7 m once freed', () => {
  const { a, b } = fixture();
  assert.equal(a.eyeHeight, PLAYER_BODY.eyeHeight);
  a.pinBy(holder(), 0, 4);
  assert.equal(a.eyeHeight, PLAYER_BODY.lyingEyeHeight);
  assert.equal(a.eyeHeight, 0.3);
  a.releasePin(1);
  assert.equal(a.eyeHeight, 1.7);
  b.damageable.takeDamage(new DamageInfo({ amount: 100, sourceId: 'x', targetId: 'b' }));
  assert.equal(b.eyeHeight, 0.3);
});
