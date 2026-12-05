import test from 'node:test';
import assert from 'node:assert/strict';
import { ReachSpot } from '../web/js/game/access/ReachSpot.js';

const at = (x, z, body = { radius: 0.35 }) => ({ id: 'p', position: { x, z }, body, damageable: { alive: true }, downed: false });

test('reach is measured from the edge of the body', () => {
  const spot = new ReachSpot('s', { x: 0, z: 0 }, 1);
  assert.ok(Math.abs(spot.distanceTo(at(1.3, 0)) - 0.95) < 1e-9);
  assert.equal(spot.reaches(at(1.35, 0)), true);
  assert.equal(spot.reaches(at(1.36, 0)), false);
  assert.equal(spot.distanceTo(at(2, 0, null)), 2, 'no body counts as 0');
});

test('a negative reach or a bad spot throws', () => {
  assert.throws(() => new ReachSpot('s', { x: 0, z: 0 }, -1), RangeError);
  assert.throws(() => new ReachSpot('s', { x: NaN, z: 0 }, 1), TypeError);
});

test('standing is false for the dead and the downed', () => {
  assert.equal(ReachSpot.standing(at(0, 0)), true);
  assert.equal(ReachSpot.standing({ ...at(0, 0), damageable: { alive: false } }), false);
  assert.equal(ReachSpot.standing({ ...at(0, 0), downed: true }), false);
  assert.equal(ReachSpot.standing(null), false);
});

test('offer writes its five fields and returns out', () => {
  const out = {};
  assert.equal(ReachSpot.offer(out, 'v', null), out);
  assert.deepEqual(out, { name: '', swap: false, full: false, verb: 'v', note: null });
});
