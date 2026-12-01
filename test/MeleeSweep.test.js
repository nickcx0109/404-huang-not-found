import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { MeleeSwing } from '../web/js/weapons/MeleeSwing.js';
import { MeleeSweep } from '../web/js/weapons/MeleeSweep.js';
import { EVENTS } from '../web/js/game/events.js';

function createContext({ boxes = [], origin = { x: 0, y: 1.6, z: 0 }, direction = { x: 0, y: 0, z: -1 } } = {}) {
  const collision = new CollisionWorld();
  for (const box of boxes) collision.add(box);
  const events = new EventBus();
  const hits = [];
  events.on(EVENTS.DAMAGE_REQUESTED, info => hits.push(info));
  const ctx = {
    events,
    collision,
    enemies: [],
    aim: { origin: { ...origin }, direction: { ...direction } },
  };
  return { ctx, hits };
}

function makeEnemy(id, x, z, { radius = 0.35, y = 0, alive = true } = {}) {
  return { id, radius, position: { x, y, z }, damageable: { alive } };
}

test('MeleeSweep extends MeleeSwing, hits every living enemy in range and arc, and returns the closest hit', () => {
  const sweep = new MeleeSweep();
  assert.ok(sweep instanceof MeleeSwing);

  const { ctx, hits } = createContext();
  ctx.enemies.push(
    makeEnemy('far_in', 0, -2.5),
    makeEnemy('dead_close', 0, -0.8, { alive: false }),
    makeEnemy('mid_left', -1.2, -1.2),
    makeEnemy('near_right', 0.6, -0.8),
  );
  const shot = { damage: 70, range: 2.6, minDot: Math.cos((75 * Math.PI) / 180) };

  const result = sweep.fire(shot, ctx, 'p1');
  assert.deepEqual(hits.map(info => info.targetId), ['far_in', 'mid_left', 'near_right']);
  for (const info of hits) {
    assert.ok(info instanceof DamageInfo);
    assert.equal(info.amount, 70);
    assert.equal(info.sourceId, 'p1');
    assert.equal(info.hitPart, 'body');
    assert.equal(info.kind, 'melee');
  }
  assert.equal(result.targetId, 'near_right');
  assert.equal(result.hitPart, 'body');
  assert.ok(Math.abs(result.distance - (1.0 - 0.35)) < 1e-9);
});

test('Range check subtracts enemy radius and measures on the ground plane', () => {
  const sweep = new MeleeSweep();
  const { ctx, hits } = createContext();
  ctx.enemies.push(
    makeEnemy('at_edge', 0, -2.35, { radius: 0.35 }),
    makeEnemy('past_edge', 0, -2.36, { radius: 0.35 }),
    makeEnemy('wide_enemy', 0, -2.75, { radius: 0.8 }),
    makeEnemy('elevated', 0, -1.5, { radius: 0.35, y: 5 }),
  );
  const shot = { damage: 45, range: 2.0, minDot: 0.5 };

  const result = sweep.fire(shot, ctx, 'p2');
  assert.deepEqual(hits.map(info => info.targetId), ['at_edge', 'wide_enemy', 'elevated']);
  assert.equal(result.targetId, 'elevated');
  assert.ok(Math.abs(result.distance - (1.5 - 0.35)) < 1e-9);
});

test('Arc check normalizes pitched facing and hits overlapping enemies regardless of angle', () => {
  const sweep = new MeleeSweep();
  const { ctx, hits } = createContext({ direction: { x: 0, y: 0.8, z: -0.6 } });
  const cos45 = Math.cos(Math.PI / 4);
  const deg = angle => (angle * Math.PI) / 180;
  ctx.enemies.push(
    makeEnemy('inside_arc', Math.sin(deg(40)) * 2, -Math.cos(deg(40)) * 2),
    makeEnemy('outside_arc', Math.sin(deg(50)) * 2, -Math.cos(deg(50)) * 2),
    makeEnemy('behind', 0, 1.5),
    makeEnemy('overlap_behind', 0, 0.25, { radius: 0.35 }),
    makeEnemy('same_spot', 0, 0, { radius: 0.35 }),
  );
  const shot = { damage: 60, range: 2.5, minDot: cos45 };

  const result = sweep.fire(shot, ctx, 'p1');
  assert.deepEqual(hits.map(info => info.targetId), ['inside_arc', 'overlap_behind', 'same_spot']);
  assert.equal(result.targetId, 'overlap_behind');
  assert.equal(result.distance, 0);
});

test('Vertical or zero aim direction returns null without emitting damage', () => {
  const sweep = new MeleeSweep();
  const shot = { damage: 70, range: 2.6, minDot: 0.2 };
  for (const direction of [
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 0 },
  ]) {
    const { ctx, hits } = createContext({ direction });
    ctx.enemies.push(makeEnemy('front', 0, -1));
    assert.equal(sweep.fire(shot, ctx, 'p1'), null);
    assert.equal(hits.length, 0);
  }
});

test('Walls block shielded enemies while letting exposed, front-of-wall, and over-low-wall hits land', () => {
  const sweep = new MeleeSweep();
  const wall = new Aabb(-0.8, 0, -1.2, 0.8, 3, -1.0, 'tall_wall');
  const backWall = new Aabb(-5, 0, -3.0, -2, 3, -2.8, 'back_wall');
  const lowCrate = new Aabb(1.0, 0, -1.2, 2.5, 1.0, -1.0, 'low_crate');
  const { ctx, hits } = createContext({ boxes: [wall, backWall, lowCrate] });

  ctx.enemies.push(
    makeEnemy('hidden_closer', 0, -1.6),
    makeEnemy('exposed_side', -1.8, -1.0),
    makeEnemy('in_front_of_back_wall', -2.1, -1.5),
    makeEnemy('behind_low_crate', 1.6, -1.8),
  );
  const shot = { damage: 70, range: 3.0, minDot: 0.1 };

  const result = sweep.fire(shot, ctx, 'p1');
  assert.deepEqual(hits.map(info => info.targetId), [
    'exposed_side',
    'in_front_of_back_wall',
    'behind_low_crate',
  ]);
  const expectedClosest = Math.hypot(-1.8, -1.0) - 0.35;
  assert.equal(result.targetId, 'exposed_side');
  assert.ok(Math.abs(result.distance - expectedClosest) < 1e-9);
});

test('Returns null and emits no events when no enemy is hit', () => {
  const sweep = new MeleeSweep();
  const { ctx, hits } = createContext({ boxes: [new Aabb(-3, 0, -1.1, 3, 3, -0.9, 'wall')] });
  const shot = { damage: 70, range: 2.0, minDot: 0.5 };

  assert.equal(sweep.fire(shot, ctx, 'p1'), null);
  ctx.enemies.push(
    makeEnemy('dead', 0, -0.5, { alive: false }),
    makeEnemy('too_far', 0, -5),
    makeEnemy('blocked', 0, -1.8),
  );
  assert.equal(sweep.fire(shot, ctx, 'p1'), null);
  assert.equal(hits.length, 0);
});
