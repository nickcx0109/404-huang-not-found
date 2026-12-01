import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { ThrowFire } from '../web/js/weapons/ThrowFire.js';
import { EVENTS } from '../web/js/game/events.js';

function assertVecClose(actual, expected, eps = 1e-9) {
  assert.ok(Math.abs(actual.x - expected.x) < eps, `x: ${actual.x} vs ${expected.x}`);
  assert.ok(Math.abs(actual.y - expected.y) < eps, `y: ${actual.y} vs ${expected.y}`);
  assert.ok(Math.abs(actual.z - expected.z) < eps, `z: ${actual.z} vs ${expected.z}`);
}

test('ThrowFire launches 0.4 m ahead of origin and 0.15 m below aim ray with velocity along aim plus lift', () => {
  const mode = new ThrowFire();
  const events = new EventBus();
  const ctx = {
    events,
    time: 4.25,
    effects: [],
    aim: { origin: { x: 2, y: 1.7, z: -3 }, direction: { x: 0, y: 0, z: -1 } },
  };
  let captured = null;
  const fakeEffect = { kind: 'grenade' };
  const shot = {
    itemId: 'grenade',
    speed: 13,
    lift: 3,
    launch(options) {
      captured = options;
      return fakeEffect;
    },
  };

  const result = mode.fire(shot, ctx, 'p1');
  assert.equal(result, null);
  assert.ok(captured);
  assertVecClose(captured.position, { x: 2, y: 1.55, z: -3.4 });
  assertVecClose(captured.velocity, { x: 0, y: 3, z: -13 });
  assert.equal(captured.ownerId, 'p1');
  assert.equal(captured.time, 4.25);
});

test('ThrowFire applies pitched and diagonal aim to position and velocity, including zero lift', () => {
  const mode = new ThrowFire();
  const events = new EventBus();

  let capturedUp = null;
  const ctxUp = {
    events,
    time: 1.5,
    effects: [],
    aim: { origin: { x: -1, y: 2.0, z: 5 }, direction: { x: 0.6, y: 0.8, z: 0 } },
  };
  mode.fire({
    itemId: 'grenade',
    speed: 10,
    lift: 2.5,
    launch(options) {
      capturedUp = options;
      return { id: 'up' };
    },
  }, ctxUp, 'p1');
  assertVecClose(capturedUp.position, { x: -0.76, y: 2.17, z: 5 });
  assertVecClose(capturedUp.velocity, { x: 6, y: 10.5, z: 0 });

  let capturedDown = null;
  const ctxDown = {
    events,
    time: 2.0,
    effects: [],
    aim: { origin: { x: 0, y: 1.6, z: 0 }, direction: { x: 0, y: -0.6, z: 0.8 } },
  };
  mode.fire({
    itemId: 'molotov',
    speed: 12,
    lift: 0,
    launch(options) {
      capturedDown = options;
      return { id: 'down' };
    },
  }, ctxDown, 'p2');
  assertVecClose(capturedDown.position, { x: 0, y: 1.21, z: 0.32 });
  assertVecClose(capturedDown.velocity, { x: 0, y: -7.2, z: 9.6 });
});

test('ThrowFire appends the launched effect to ctx.effects before emitting ITEM_THROWN and does not mutate aim', () => {
  const mode = new ThrowFire();
  const events = new EventBus();
  const existing = { kind: 'existing' };
  const origin = { x: 1, y: 1.6, z: 2 };
  const direction = { x: 0, y: 0, z: -1 };
  const ctx = { events, time: 7, effects: [existing], aim: { origin, direction } };

  const launched = { kind: 'molotov', tag: 'new' };
  const seen = [];
  events.on(EVENTS.ITEM_THROWN, detail => {
    seen.push({ detail, inEffectsAtEmit: ctx.effects.includes(detail.effect), effectCount: ctx.effects.length });
  });

  mode.fire({
    itemId: 'molotov',
    speed: 13,
    lift: 3,
    launch: () => launched,
  }, ctx, 'p3');

  assert.deepEqual(ctx.effects, [existing, launched]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].inEffectsAtEmit, true);
  assert.equal(seen[0].effectCount, 2);
  assert.deepEqual(seen[0].detail, { ownerId: 'p3', itemId: 'molotov', effect: launched });
  assert.deepEqual(origin, { x: 1, y: 1.6, z: 2 });
  assert.deepEqual(direction, { x: 0, y: 0, z: -1 });
});

test('ThrowFire propagates launch errors without pushing to ctx.effects or emitting ITEM_THROWN', () => {
  const mode = new ThrowFire();
  const events = new EventBus();
  const thrown = [];
  events.on(EVENTS.ITEM_THROWN, detail => thrown.push(detail));
  const ctx = {
    events,
    time: 0,
    effects: [],
    aim: { origin: { x: 0, y: 1.6, z: 0 }, direction: { x: 0, y: 0, z: -1 } },
  };

  assert.throws(() => mode.fire({
    itemId: 'broken',
    speed: 13,
    lift: 3,
    launch: () => { throw new Error('launch failed'); },
  }, ctx, 'p1'), /launch failed/);
  assert.equal(ctx.effects.length, 0);
  assert.equal(thrown.length, 0);
});
