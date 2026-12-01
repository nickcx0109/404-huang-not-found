import test from 'node:test';
import assert from 'node:assert/strict';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';

const R = 0.35;

function worldWith(...colliders) {
  const world = new CollisionWorld();
  for (const c of colliders) world.add(Aabb.fromCollider({ y: 0, ...c }));
  return world;
}

test('invisible colliders are not climbable, visible ones are', () => {
  assert.equal(Aabb.fromCollider({ x: 0, z: 0, w: 1, d: 1, h: 1, visible: false }).climbable, false);
  assert.equal(Aabb.fromCollider({ x: 0, z: 0, w: 1, d: 1, h: 1 }).climbable, true);
  assert.equal(Aabb.fromCollider({ x: 0, z: 0, w: 1, d: 1, h: 1, visible: true }).climbable, true);
  assert.equal(new Aabb(0, 0, 0, 1, 1, 1).climbable, true);
});

test('supportAt: the ground is 0, the top of a box under the footprint is its height', () => {
  const world = worldWith({ id: 'crate', x: 0, z: 0, w: 1, d: 1, h: 0.7 });
  assert.equal(world.supportAt(5, 5, R, 0, 0.45), 0);
  assert.equal(world.supportAt(0, 0, R, 0.7), 0.7);
  assert.equal(world.supportAt(0.8, 0, R, 0.7), 0.7, 'footprint still touches the edge');
  assert.equal(world.supportAt(0.9, 0, R, 0.7), 0, 'footprint is past the edge');
});

test('supportAt: a top above the reach is not support', () => {
  const world = worldWith({ x: 0, z: 0, w: 1, d: 1, h: 0.7 });
  assert.equal(world.supportAt(0, 0, R, 0, 0.45), 0);
  assert.equal(world.supportAt(0, 0, R, 0, 0.7), 0.7);
  assert.equal(world.supportAt(0, 0, R, 0.3, 0.45), 0.7);
});

test('supportAt: takes the highest top among stacked boxes, and skips invisible walls', () => {
  const world = worldWith(
    { id: 'low', x: 0, z: 0, w: 2, d: 2, h: 0.3 },
    { id: 'high', x: 0, z: 0, w: 1, d: 1, h: 0.44 },
    { id: 'wall', x: 0, z: 0, w: 3, d: 3, h: 0.4, visible: false },
  );
  assert.equal(world.supportAt(0, 0, R, 0, 0.45), 0.44);
  assert.equal(world.supportAt(0.9, 0, R, 0, 0.45), 0.3);
  const onlyWall = worldWith({ x: 0, z: 0, w: 3, d: 3, h: 0.4, visible: false });
  assert.equal(onlyWall.supportAt(0, 0, R, 0, 0.45), 0);
});

test('supportAt: a floating slab above the feet cannot be stood on from below', () => {
  const world = worldWith({ x: 0, z: 0, w: 2, d: 2, y: 1, h: 0.2 });
  assert.equal(world.supportAt(0, 0, R, 0.9, 0.45), 0);
  assert.equal(world.supportAt(0, 0, R, 1.2, 0.45), 1.2);
});

test('ceilingAt: lowest underside above a height, Infinity under open sky', () => {
  const world = worldWith({ x: 0, z: 0, w: 2, d: 2, y: 2.5, h: 1 }, { x: 0, z: 0, w: 2, d: 2, y: 4, h: 1 });
  assert.equal(world.ceilingAt(0, 0, R, 0), 2.5);
  assert.equal(world.ceilingAt(0, 0, R, 3), 4);
  assert.equal(world.ceilingAt(9, 9, R, 0), Infinity);
});

test('move with lift steps over a low box but a taller box still blocks', () => {
  const world = worldWith(
    { id: 'curb', x: 0, z: 0, w: 1, d: 4, h: 0.4 },
    { id: 'wall', x: 5, z: 0, w: 1, d: 4, h: 1.2 },
  );
  const blocked = world.move(-1, 0, 1.2, 0, R, 0, 1.8, {}, 0);
  assert.equal(blocked.hitX, true);
  const stepped = world.move(-1, 0, 1.2, 0, R, 0, 1.8, {}, 0.45);
  assert.equal(stepped.hitX, false);
  assert.ok(Math.abs(stepped.x - 0.2) < 1e-9);
  const high = world.move(3, 0, 1.2, 0, R, 0, 1.8, {}, 0.45);
  assert.equal(high.hitX, true, 'a 1.2 m box is not within the lift');
});

test('move with lift never steps over an invisible wall', () => {
  const world = worldWith({ id: 'edge', x: 0, z: 0, w: 1, d: 4, h: 0.3, visible: false });
  const moved = world.move(-1, 0, 1.2, 0, R, 0, 1.8, {}, 0.45);
  assert.equal(moved.hitX, true);
  assert.ok(moved.x < -0.5);
});

test('move without lift keeps its old behaviour', () => {
  const world = worldWith({ x: 0, z: 0, w: 1, d: 4, h: 0.1 });
  assert.equal(world.move(-1, 0, 1.2, 0, R, 0, 1.8).hitX, true);
  assert.equal(world.move(-1, 0, 1.2, 0, R, 0.1, 1.9).hitX, false, 'feet on top of the box');
});
