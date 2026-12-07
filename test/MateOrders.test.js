import test from 'node:test';
import assert from 'node:assert/strict';
import { MateOrder, FollowOrder, HoldOrder, GoToOrder, FetchOrder } from '../web/js/bots/orders/MateOrder.js';
import { SquadOrder } from '../web/js/bots/SquadOrder.js';
import { PointedTarget } from '../web/js/bots/orders/PointedTarget.js';
import { FetchBehaviour } from '../web/js/bots/behaviours/FetchBehaviour.js';
import { HoldPositionBehaviour } from '../web/js/bots/behaviours/HoldPositionBehaviour.js';
import { LeashedReviveBehaviour } from '../web/js/bots/behaviours/LeashedReviveBehaviour.js';
import { BotCommand } from '../web/js/bots/BotCommand.js';
import { AimMotor } from '../web/js/bots/AimMotor.js';
import { TeamAwareness } from '../web/js/bots/TeamAwareness.js';
import { OrderedGoal } from '../web/js/bots/OrderedGoal.js';

// ---- the orders -----------------------------------------------------------------------------------

test('MateOrder is abstract; each kind answers spot, anchor and item its own way (G81)', () => {
  assert.throws(() => new MateOrder('x'), TypeError);
  const follow = new FollowOrder();
  assert.deepEqual([follow.kind, follow.spot, follow.anchor, follow.item], ['follow', null, null, null]);
  const hold = new HoldOrder({ x: 1, z: 2 });
  assert.deepEqual([hold.kind, hold.spot, hold.anchor, hold.item], ['hold', { x: 1, z: 2, yaw: 0 }, { x: 1, z: 2, yaw: 0 }, null]);
  const go = new GoToOrder({ x: 3, z: 4, yaw: 1 });
  assert.equal(go.kind, 'goto');
  assert.ok(go instanceof HoldOrder, 'going there is holding there');
  assert.deepEqual(go.spot, { x: 3, z: 4, yaw: 1 });
  const fetch = new FetchOrder({ id: 'w1', x: 5, z: 6 });
  assert.deepEqual([fetch.kind, fetch.spot, fetch.anchor], ['fetch', null, null]);
  assert.deepEqual(fetch.item, { id: 'w1', x: 5, z: 6, radius: 1.2 });
  const source = { x: 1, z: 1 };
  const copy = new HoldOrder(source);
  source.x = 9;
  assert.equal(copy.spot.x, 1, 'an order keeps its own copy');
});

test('SquadOrder gives one AI an order and leaves the other\'s alone (G81)', () => {
  const order = new SquadOrder();
  order.give(1, new GoToOrder({ x: 10, z: 0 }));
  assert.equal(order.kindFor(0), 'follow');
  assert.equal(order.kindFor(1), 'goto');
  assert.equal(order.spotFor(0), null);
  assert.deepEqual(order.spotFor(1), { x: 10, z: 0, yaw: 0 });
  assert.equal(order.holding, true, 'someone is under an order');
  assert.equal(order.kind, 'hold', 'so G calls them all back');
  assert.equal(order.reaches(1, { x: 26, z: 0 }), false, 'leashed to where it was sent');
  assert.equal(order.reaches(0, { x: 1e6, z: 0 }), true);
  order.give(0, new FetchOrder({ id: 'w', x: 1, z: 1 }));
  assert.equal(order.itemFor(0).id, 'w');
  assert.equal(order.itemFor(1), null);
  assert.equal(order.reaches(0, { x: 1e6, z: 0 }), true, 'a fetch is not leashed');
  order.follow(0);
  assert.equal(order.kindFor(0), 'follow');
  assert.equal(order.kindFor(1), 'goto', 'only that one');
  order.follow();
  assert.equal(order.holding, false);
  assert.equal(order.kindFor(1), 'follow');
});

test('the squad-wide hold and follow are exactly as before G81', () => {
  const order = new SquadOrder();
  order.give(0, new FetchOrder({ id: 'w', x: 1, z: 1 }));
  order.hold([{ x: 0, z: 0, yaw: 1 }, { x: 5, z: 0, yaw: 2 }]);
  assert.deepEqual([order.kindFor(0), order.kindFor(1)], ['hold', 'hold'], 'hold replaces every order');
  assert.equal(order.itemFor(0), null);
  order.follow();
  assert.equal(order.kind, 'follow');
  assert.equal(order.kindFor(0), 'follow');
});

test('OrderedGoal walks an AI to where it was sent, as to a held spot', () => {
  const order = new SquadOrder();
  const goal = new OrderedGoal({ level: {}, destination: () => ({ x: 7, z: 7 }), progress: () => 0 }, order, 1);
  order.give(1, new GoToOrder({ x: 20, z: 0, yaw: 0 }));
  assert.deepEqual(goal.destination({ x: 0, z: 0 }), { x: 20, z: 0, yaw: 0 });
  assert.equal(goal.destination({ x: 19.5, z: 0 }), null, 'arrived');
  order.give(1, new FetchOrder({ id: 'w', x: 3, z: 3 }));
  assert.deepEqual(goal.destination({ x: 0, z: 0 }), { x: 7, z: 7 }, 'fetching: its goal is following again');
});

// ---- behaviours under the new orders --------------------------------------------------------------

function brainAt(x = 0, z = 0, slot = 0) {
  const brain = {
    self: { x, z, yaw: 0 }, time: 5, slot, team: new TeamAwareness(), order: new SquadOrder(),
    command: new BotCommand(), aim: new AimMotor(10), knownItems: new Map(),
    walkedTo: null, sprinted: false, stood: 0, sprintOk: true,
    goal: { destination: () => null },
    walkTo(point, { sprint = false } = {}) { this.walkedTo = point; this.sprinted = sprint; },
    standStill() { this.stood++; },
    wantsSprint() { return this.sprintOk; },
  };
  return brain;
}

test('FetchBehaviour wants only an AI sent for something; a brain with no order never', () => {
  const fetch = new FetchBehaviour();
  assert.equal(fetch.name, 'fetch');
  const brain = brainAt();
  assert.equal(fetch.wants(brain), false);
  assert.equal(fetch.wants({ ...brain, order: undefined }), false, 'the server\'s brains');
  brain.order.give(0, new FetchOrder({ id: 'w', x: 10, z: 0 }));
  assert.equal(fetch.wants(brain), true);
  brain.slot = 1;
  assert.equal(fetch.wants(brain), false, 'the other AI was not sent');
});

test('FetchBehaviour walks over, sprinting from afar, presses E once beside it and follows again', () => {
  const fetch = new FetchBehaviour();
  const brain = brainAt(-20, 0);
  brain.order.give(0, new FetchOrder({ id: 'w', x: 0, z: 0, radius: 1.2 }));
  brain.knownItems.set('w', {});
  fetch.update(1 / 30, brain);
  assert.deepEqual([brain.walkedTo.x, brain.walkedTo.z], [0, 0]);
  assert.equal(brain.sprinted, true, '20 m: sprint');
  assert.equal(brain.command.interact, false);
  brain.self.x = -3;
  fetch.update(1 / 30, brain);
  assert.equal(brain.sprinted, false, '3 m: walk');
  brain.self.x = -1;
  fetch.update(1 / 30, brain);
  assert.equal(brain.command.interact, true, 'E beside it');
  assert.equal(brain.stood, 1);
  assert.equal(brain.order.kindFor(0), 'follow', 'the errand is done');
  assert.equal(brain.knownItems.has('w'), false);
  assert.equal(fetch.wants(brain), false);
});

test('FetchBehaviour gives up an errand it cannot finish in time', () => {
  const fetch = new FetchBehaviour({ giveUpSeconds: 5 });
  const brain = brainAt(-50, 0);
  brain.order.give(0, new FetchOrder({ id: 'w', x: 0, z: 0 }));
  fetch.update(1 / 30, brain);
  brain.time += 4;
  fetch.update(1 / 30, brain);
  assert.equal(brain.order.kindFor(0), 'fetch');
  brain.time += 2;
  fetch.update(1 / 30, brain);
  assert.equal(brain.order.kindFor(0), 'follow');
  assert.equal(brain.command.interact, false, 'no E from afar');
  // A new errand starts a new clock.
  brain.order.give(0, new FetchOrder({ id: 'w2', x: 0, z: 0 }));
  brain.time += 1;
  fetch.update(1 / 30, brain);
  assert.equal(brain.order.kindFor(0), 'fetch');
});

test('HoldPositionBehaviour keeps an AI sent somewhere, and only that one (G81)', () => {
  const hold = new HoldPositionBehaviour();
  const brain = brainAt();
  brain.order.give(1, new GoToOrder({ x: 10, z: 0 }));
  assert.equal(hold.wants(brain), false, 'slot 0 still follows');
  brain.slot = 1;
  assert.equal(hold.wants(brain), true);
  brain.order.give(1, new FetchOrder({ id: 'w', x: 1, z: 1 }));
  assert.equal(hold.wants(brain), false, 'a fetch keeps no spot');
});

test('LeashedReviveBehaviour leashes only the AI that keeps a spot (G81)', () => {
  const leashed = new LeashedReviveBehaviour();
  const brain = brainAt();
  brain.team.observe([{ id: 'p1', x: 0, z: -30, yaw: 0, human: true, standing: false, downed: true, pinned: false, holderId: null }],
    brain.self, 0);
  brain.order.give(1, new HoldOrder({ x: 0, z: 0 }));
  assert.equal(leashed.target(brain)?.id, 'p1', 'slot 0 follows: the whole call radius');
  brain.slot = 1;
  assert.equal(leashed.target(brain), null, 'slot 1 holds: 30 m is past its leash');
});

// ---- where the crosshair points -------------------------------------------------------------------

const eye = { x: 0, y: 1.7, z: 0 };
const toward = (x, y, z) => ({ origin: eye, direction: { x, y, z } });
const wallAt = distance => ({ raycast: () => distance });
const noWall = { raycast: () => Infinity };
const pickup = (id, x, z, extra = {}) => ({ id, position: { x, y: 0, z }, radius: 1.2, empty: false, ...extra });

test('PointedTarget: looking down at the floor gives the spot where the line meets it', () => {
  const target = PointedTarget.find(toward(0, -1.7, -10), { collision: noWall, floorY: 0 });
  assert.ok(target.spot);
  assert.ok(Math.abs(target.spot.x) < 1e-9);
  assert.ok(Math.abs(target.spot.z + 10) < 1e-9);
  const raised = PointedTarget.find(toward(0, -0.7, -10), { collision: noWall, floorY: 1 });
  assert.ok(Math.abs(raised.spot.z + 10) < 1e-9, 'from the floor the person stands on');
});

test('PointedTarget: a weapon near the line comes first, the nearest one along it, never one behind a wall', () => {
  const pickups = [pickup('far', 0, -20), pickup('near', 0.5, -8), pickup('side', 5, -8), pickup('gone', 0, -4, { empty: true })];
  const direction = { x: 0, y: -1.4 / 8, z: -1 };
  assert.deepEqual(PointedTarget.find({ origin: eye, direction }, { collision: noWall, pickups }),
    { item: { id: 'near', x: 0.5, z: -8, radius: 1.2 } });
  const behind = PointedTarget.find({ origin: eye, direction }, { collision: wallAt(3), pickups });
  assert.equal(behind.item, undefined, 'a wall 3 m off hides them');
  assert.ok(behind.spot, 'but there is still a spot short of the wall');
});

test('PointedTarget: at a wall the spot is on the floor short of it; at the sky or too far, nothing', () => {
  const level = PointedTarget.find(toward(1, 0, 0), { collision: wallAt(10) });
  assert.ok(Math.abs(level.spot.x - (10 - PointedTarget.WALL_GAP)) < 1e-9);
  assert.ok(Math.abs(level.spot.z) < 1e-9);
  assert.equal(PointedTarget.find(toward(0, 1, -1), { collision: noWall }), null, 'the sky');
  assert.equal(PointedTarget.find(toward(1, 0, 0), { collision: wallAt(100) }), null, 'past the reach');
  assert.equal(PointedTarget.find(toward(0, -0.001, -1), { collision: noWall }), null, 'the floor far beyond reach');
  assert.equal(PointedTarget.find(null, {}), null);
  assert.equal(PointedTarget.find({ origin: eye, direction: { x: NaN, y: 0, z: 0 } }, {}), null);
  assert.equal(PointedTarget.find({ origin: eye, direction: { x: 0, y: 0, z: 0 } }, {}), null);
});
