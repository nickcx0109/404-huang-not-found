import test from 'node:test';
import assert from 'node:assert/strict';
import { HuangRoute } from '../web/js/game/rescue/HuangRoute.js';
import { LevelData } from '../web/js/LevelData.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';

const goal = { x: 10, z: 0 };

test('straighten without cells is the goal alone, as a copy', () => {
  for (const cells of [null, []]) {
    const route = HuangRoute.straighten({ x: 0, z: 0 }, cells, goal, () => true);
    assert.deepEqual(route, [goal]);
    assert.notEqual(route[0], goal);
  }
});

test('straighten drops every point a straight walk can pass', () => {
  const cells = [{ x: 0.2, z: 0.2 }, { x: 2, z: 1 }, { x: 4, z: 2 }, { x: 6, z: 1 }, { x: 9.8, z: 0.2 }];
  assert.deepEqual(HuangRoute.straighten({ x: 0, z: 0 }, cells, goal, () => true), [goal]);
});

test('straighten keeps the corner a blocked pair needs, and never the snapped start cell', () => {
  const corner = { x: 5, z: 5 };
  const cells = [{ x: 0.2, z: 0.2 }, { x: 2, z: 3 }, corner, { x: 8, z: 3 }, { x: 9.8, z: 0.2 }];
  // The straight lines from the start to the goal and to anything past the corner are blocked.
  const lineFree = (x0, z0, x1, z1) => !(x0 === 0 && z0 === 0 && x1 > 5);
  const route = HuangRoute.straighten({ x: 0, z: 0 }, cells, goal, lineFree);
  assert.deepEqual(route, [corner, goal]);
  assert.ok(!route.some(point => point.x === 0.2));
  assert.equal(route.at(-1).x, goal.x);
  assert.equal(route.at(-1).z, goal.z);
});

test('plan without a path finder is the straight line', () => {
  assert.deepEqual(HuangRoute.plan(null, { x: 0, z: 0 }, goal), [goal]);
});

test('plan falls back to the straight line when no path exists', () => {
  const finder = { findPath: () => null, lineFree: () => false };
  assert.deepEqual(HuangRoute.plan(finder, { x: 0, z: 0 }, goal), [goal]);
});

test('plan walks around a wall on the real PathFinder, every leg free', () => {
  const data = new LevelData({
    name: 'route',
    bounds: { w: 40, d: 40 },
    colliders: [{ id: 'wall', x: 5, z: 0, w: 0.6, d: 8, h: 2 }],
    props: [{ name: 'wall', collider: 'wall' }],
    spawns: { players: [{ x: 0, z: 0 }], zombies: [] },
    bookmarks: [{ name: 'view', pos: [0, 2, 10], lookAt: [0, 0, 0] }],
  });
  const finder = new PathFinder(CollisionWorld.fromLevel(data), { clearance: 0.002 });
  const from = { x: 0, z: 0 };
  assert.equal(finder.lineFree(0, 0, goal.x, goal.z), false, 'the wall is in the way');
  const route = HuangRoute.plan(finder, from, goal);
  assert.ok(route.length >= 2);
  assert.deepEqual(route.at(-1), goal);
  let anchor = from;
  for (const point of route) {
    assert.ok(finder.lineFree(anchor.x, anchor.z, point.x, point.z));
    anchor = point;
  }
});
