import test from 'node:test';
import assert from 'node:assert/strict';
import { SquadOrder } from '../web/js/bots/SquadOrder.js';
import { OrderedGoal } from '../web/js/bots/OrderedGoal.js';
import { LevelGoal } from '../web/js/bots/LevelGoals.js';

test('a new order follows: no spots, everything within reach', () => {
  const order = new SquadOrder();
  assert.equal(order.kind, 'follow');
  assert.equal(order.holding, false);
  assert.equal(order.spotFor(0), null);
  assert.equal(order.reaches(0, { x: 1e6, z: -1e6 }), true);
  assert.equal(SquadOrder.LEASH, 15);
});

test('hold keeps a spot per AI and a 15 m leash; follow forgets them', () => {
  const order = new SquadOrder();
  const spots = [{ x: 0, z: 0, yaw: 1 }, { x: 5, z: 0, yaw: 2 }];
  order.hold(spots);
  assert.equal(order.kind, 'hold');
  assert.equal(order.holding, true);
  assert.deepEqual(order.spotFor(1), { x: 5, z: 0, yaw: 2 });
  assert.equal(order.spotFor(2), null);
  spots[0].x = 99;
  assert.equal(order.spotFor(0).x, 0, 'the order keeps its own copy');
  assert.equal(order.reaches(0, { x: 14, z: 0 }), true);
  assert.equal(order.reaches(0, { x: 16, z: 0 }), false);
  assert.equal(order.reaches(1, { x: 16, z: 0 }), true, 'measured from that AI\'s own spot');
  assert.equal(order.reaches(5, { x: 100, z: 0 }), true, 'an AI with no spot is not leashed');
  order.follow();
  assert.equal(order.holding, false);
  assert.equal(order.spotFor(0), null);
  assert.equal(order.reaches(0, { x: 16, z: 0 }), true);
});

test('a custom leash is used', () => {
  const order = new SquadOrder({ leash: 3 });
  order.hold([{ x: 0, z: 0, yaw: 0 }]);
  assert.equal(order.reaches(0, { x: 4, z: 0 }), false);
});

test('equip gives a brain the order and wraps its goal', () => {
  const inner = new LevelGoal({ name: 'x' });
  const brain = { slot: 1, goal: inner };
  const order = new SquadOrder();
  assert.equal(SquadOrder.equip(brain, order), brain);
  assert.equal(brain.order, order);
  assert.ok(brain.goal instanceof OrderedGoal);
  assert.equal(brain.goal.inner, inner);
  assert.equal(brain.goal.slot, 1);
});

function goal() {
  const calls = [];
  const inner = { level: {}, destination: self => { calls.push(self); return { x: 7, z: 7 }; }, progress: (x, z) => x * 10 + z };
  const order = new SquadOrder();
  return { calls, order, goal: new OrderedGoal(inner, order, 0) };
}
const at = x => ({ x, z: 0 });

test('OrderedGoal is its inner goal while following', () => {
  const { goal: g, calls } = goal();
  assert.deepEqual(g.destination(at(3)), { x: 7, z: 7 });
  assert.equal(calls.length, 1);
  assert.equal(g.canFinish(), false);
  assert.equal(g.progress(2, 3), 23, 'progress is the inner goal\'s, for the simulator');
});

test('OrderedGoal holding walks back past 2 m, stops inside 0.8 m, and does not flicker between', () => {
  const { goal: g, order, calls } = goal();
  order.hold([{ x: 0, z: 0, yaw: 0 }]);
  assert.equal(g.destination(at(1)), null, '1 m off: already there');
  assert.deepEqual(g.destination(at(3)), { x: 0, z: 0, yaw: 0 }, '3 m off: go back');
  assert.deepEqual(g.destination(at(1.5)), { x: 0, z: 0, yaw: 0 }, 'on the way back, 1.5 m: keep going');
  assert.equal(g.destination(at(0.5)), null, 'arrived');
  assert.equal(g.destination(at(1.5)), null, 'and 1.5 m off is not far enough to start again');
  assert.equal(calls.length, 0, 'the inner goal is not asked while holding');
});

test('OrderedGoal follows again when the order does, and when it has no spot for its slot', () => {
  const { goal: g, order } = goal();
  order.hold([{ x: 0, z: 0, yaw: 0 }]);
  g.destination(at(5));
  order.follow();
  assert.deepEqual(g.destination(at(5)), { x: 7, z: 7 });
  const third = new OrderedGoal({ level: {}, destination: () => ({ x: 1, z: 1 }), progress: () => 0 }, order, 2);
  order.hold([{ x: 0, z: 0, yaw: 0 }]);
  assert.deepEqual(third.destination(at(50)), { x: 1, z: 1 });
});
