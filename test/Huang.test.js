import test from 'node:test';
import assert from 'node:assert/strict';
import { Huang, HUANG_STATES, HUANG_RULES } from '../web/js/game/rescue/Huang.js';

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, (message || '') + ' expected ' + expected + ', got ' + actual);

test('Huang starts hidden and does nothing until he emerges', () => {
  const huang = new Huang();
  assert.equal(huang.state, 'hidden');
  assert.equal(huang.rise, 0);
  assert.equal(huang.arrived, false);
  huang.update(1);
  assert.equal(huang.state, 'hidden');
  assert.equal(huang.status, huang.status);
  assert.deepEqual(huang.status, { state: 'hidden', x: 0, z: 0, yaw: 0, rise: 0 });
  assert.equal(HUANG_RULES.riseSeconds, 2.5);
  assert.equal(HUANG_STATES.WAITING, 'waiting');
});

test('the rules must be positive and finite', () => {
  assert.throws(() => new Huang({ riseSeconds: 0, walkSpeed: 1 }), RangeError);
  assert.throws(() => new Huang({ riseSeconds: 1, walkSpeed: -1 }), RangeError);
  assert.throws(() => new Huang({ riseSeconds: NaN, walkSpeed: 1 }), RangeError);
  assert.throws(() => new Huang({ riseSeconds: 1, walkSpeed: Infinity }), RangeError);
});

test('emerge lays him down at the spot facing the route, once', () => {
  const huang = new Huang();
  assert.equal(huang.emerge({ x: 0, z: 0 }, [{ x: 0, z: -3 }], 0), true);
  assert.equal(huang.state, 'rising');
  assert.equal(huang.x, 0);
  assert.equal(huang.z, 0);
  assert.equal(huang.yaw, 0);
  assert.equal(huang.emerge({ x: 5, z: 5 }, [{ x: 9, z: 9 }], 1), false);
  assert.equal(huang.x, 0);
  assert.equal(huang.z, 0);
  assert.equal(huang.state, 'rising');
});

test('rising takes riseSeconds without moving, then he walks', () => {
  const huang = new Huang();
  huang.emerge({ x: 1, z: 2 }, [{ x: 1, z: -8 }], 0);
  huang.update(1.25);
  near(huang.rise, 0.5);
  assert.equal(huang.state, 'rising');
  assert.equal(huang.x, 1);
  assert.equal(huang.z, 2);
  huang.update(1.25);
  assert.equal(huang.state, 'walking');
  assert.equal(huang.rise, 1);
  assert.equal(huang.z, 2, 'he does not move on the step he stands up');
});

test('walking covers walkSpeed metres a second toward the point', () => {
  const huang = new Huang();
  huang.emerge({ x: 0, z: 0 }, [{ x: 0, z: -10 }], 0);
  huang.update(2.5);
  huang.update(1);
  near(huang.z, -1.8);
  near(huang.x, 0);
  assert.equal(huang.state, 'walking');
  assert.equal(huang.yaw, 0);
});

test('a big step turns the corner and carries leftover distance into the next leg', () => {
  const huang = new Huang();
  const goalYaw = Math.PI / 2;
  huang.emerge({ x: 0, z: 0 }, [{ x: 3, z: 0 }, { x: 3, z: -4 }], goalYaw);
  huang.update(2.5);
  huang.update(1.5); // 2.7 m: 3 m is not reached
  near(huang.x, 2.7);
  huang.update(1.0); // 1.8 m more: 0.3 to the corner, 1.5 up the second leg
  near(huang.x, 3);
  near(huang.z, -1.5);
  assert.equal(huang.yaw, Math.atan2(0, 4));
  huang.update(10);
  near(huang.x, 3);
  near(huang.z, -4);
  assert.equal(huang.state, 'waiting');
  assert.equal(huang.arrived, true);
  assert.equal(huang.yaw, goalYaw);
  huang.update(1);
  near(huang.z, -4);
});

test('an empty route waits right after rising, facing the goal', () => {
  const huang = new Huang();
  huang.emerge({ x: 4, z: 4 }, [], 0.7);
  assert.equal(huang.yaw, 0.7);
  huang.update(2.5);
  assert.equal(huang.state, 'waiting');
  assert.equal(huang.yaw, 0.7);
  assert.equal(huang.x, 4);
});

test('yaw follows the snapshot convention: toward +X is -PI/2', () => {
  const huang = new Huang();
  huang.emerge({ x: 0, z: 0 }, [{ x: 5, z: 0 }], 0);
  assert.equal(huang.yaw, Math.atan2(-1, 0));
  huang.update(2.5);
  huang.update(0.1);
  assert.equal(huang.yaw, -Math.PI / 2);
});

test('the route is copied, so the caller may reuse it', () => {
  const huang = new Huang();
  const route = [{ x: 0, z: -2 }];
  huang.emerge({ x: 0, z: 0 }, route, 0);
  route[0].z = 100;
  route.length = 0;
  huang.update(2.5);
  huang.update(5);
  near(huang.z, -2);
});
