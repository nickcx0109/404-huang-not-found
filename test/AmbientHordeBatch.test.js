import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { AmbientHordeDirector } from '../web/js/game/AmbientHordeDirector.js';
import { HordeRamp } from '../web/js/game/horde/HordeRamp.js';

const HORDE = Object.freeze({
  maxAlive: 26, perExtraPlayer: 4, spawnInterval: 0.8, minDistance: 18, maxDistance: 35, reclaimDistance: 60,
  fogDistance: 28, viewHalfAngle: 55, maxPathRatio: 2.2, lookAhead: 25,
  directions: { front: 0.45, sides: 0.35, back: 0.20 }, arcs: { front: 90, back: 90 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
});

/** A ramp that brings `size` zombies at a time, up to `cap` alive, every `seconds`. */
class BatchRamp extends HordeRamp {
  constructor(size, cap, seconds) { super(); this.size = size; this.cap = cap; this.seconds = seconds; }
  count() { return this.cap; }
  interval() { return this.seconds; }
  batch() { return this.size; }
}

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function field() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -150, maxX: 150, minZ: -150, maxZ: 150 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: [] }, markers: [] }, rng: seeded(7) });
  ctx.players.push({ id: 'p1', controller: { x: 0, y: 0, z: 0, yaw: 0 }, damageable: { alive: true }, downed: false });
  return ctx;
}

/** What GameSession.spawnDue does: asks until the director says no, and puts each spawn into the field. */
function tick(director, ctx, dt) {
  director.update(dt, ctx);
  const result = {};
  let spawned = 0;
  while (director.nextSpawn(ctx, result)) {
    ctx.enemies.push({ active: true, damageable: { alive: true }, position: { x: result.x, y: 0, z: result.z } });
    spawned++;
    assert.ok(spawned < 1000, 'the director must stop asking');
  }
  return spawned;
}

function started(ramp) {
  const ctx = field();
  const director = new AmbientHordeDirector(HORDE);
  director.ramp = ramp;
  director.start(1, ctx);
  return { ctx, director };
}

test('a ramp that asks for a batch gets that many zombies at once, then a whole interval of quiet', () => {
  const { ctx, director } = started(new BatchRamp(10, 20, 6));
  assert.equal(tick(director, ctx, 0), 10, 'the first batch is due at once');
  assert.equal(tick(director, ctx, 5.9), 0, 'nothing until the interval is over');
  assert.equal(tick(director, ctx, 0.2), 10, 'the second batch');
  assert.equal(ctx.enemies.length, 20);
});

test('a batch stops at the head count and the next one waits a full interval', () => {
  const { ctx, director } = started(new BatchRamp(10, 14, 6));
  assert.equal(tick(director, ctx, 0), 10);
  assert.equal(tick(director, ctx, 6), 4, 'only as many as fit under the cap');
  assert.equal(tick(director, ctx, 1), 0, 'full: nothing more');
  assert.equal(tick(director, ctx, 6), 0, 'still full');
  for (const enemy of ctx.enemies.slice(0, 8)) enemy.damageable.alive = false;
  assert.equal(tick(director, ctx, 0), 8, 'room again: the batch fills it, no more');
});

test('every zombie of a batch keeps the spawn rules: on the ring and not in plain view', () => {
  const { ctx, director } = started(new BatchRamp(10, 40, 6));
  tick(director, ctx, 0);
  tick(director, ctx, 6);
  assert.equal(ctx.enemies.length, 20);
  for (const enemy of ctx.enemies) {
    const { x, z } = enemy.position;
    const distance = Math.hypot(x, z);
    assert.ok(distance >= HORDE.minDistance - 1e-9 && distance <= HORDE.maxDistance + 1e-9, `distance ${distance}`);
    const looking = Math.abs(Math.atan2(-x, -z)) <= HORDE.viewHalfAngle * Math.PI / 180;
    assert.ok(distance >= HORDE.fogDistance || !looking, `in plain view at ${distance} m`);
  }
});

test('the plain ramp still brings one zombie per interval', () => {
  const { ctx, director } = started(new HordeRamp());
  assert.equal(tick(director, ctx, 0), 1);
  assert.equal(tick(director, ctx, 0.5), 0);
  assert.equal(tick(director, ctx, 0.4), 1);
});

test('a batch is cut short when nobody is left to spawn for, and the wait still starts', () => {
  const { ctx, director } = started(new BatchRamp(10, 20, 6));
  const result = {};
  director.update(0, ctx);
  for (let count = 0; count < 3; count++) {
    assert.equal(director.nextSpawn(ctx, result), true);
    ctx.enemies.push({ active: true, damageable: { alive: true }, position: { x: result.x, y: 0, z: result.z } });
  }
  ctx.players[0].downed = true;
  assert.equal(director.nextSpawn(ctx, result), false);
  ctx.players[0].downed = false;
  assert.equal(tick(director, ctx, 5.9), 0, 'the interval counts from where the batch ended');
  assert.equal(tick(director, ctx, 0.2), 10);
});
