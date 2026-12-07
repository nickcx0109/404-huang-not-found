import test from 'node:test';
import assert from 'node:assert/strict';
import { WeaponHolster } from '../web/js/player/WeaponHolster.js';

const DEGREES = Math.PI / 180;

function run(holster, away, seconds, step = 0.05) {
  for (let t = 0; t < seconds - 1e-9; t += step) holster.update(step, away);
}

test('in hand the weapon is not moved at all', () => {
  const holster = new WeaponHolster();
  run(holster, false, 1);
  assert.equal(holster.active, false);
  assert.equal(holster.hidden, false);
  assert.deepEqual(holster.pose(), { drop: 0, tilt: 0 });
});

test('going down puts the weapon away over the lowering time and keeps it hidden', () => {
  const holster = new WeaponHolster({ lower: 0.5, drop: 0.5, tilt: 30 });
  run(holster, true, 0.25);
  assert.equal(holster.active, true);
  assert.equal(holster.hidden, false);
  const half = holster.pose();
  assert.ok(half.drop > 0 && half.drop < 0.5);
  run(holster, true, 0.3);
  assert.equal(holster.hidden, true);
  assert.deepEqual({ ...holster.pose() }, { drop: 0.5, tilt: 30 * DEGREES });
  run(holster, true, 3);
  assert.equal(holster.hidden, true);
});

test('the movement is eased: slow at both ends, never past the ends', () => {
  const holster = new WeaponHolster({ lower: 1 });
  const amounts = [];
  for (let i = 0; i < 8; i++) {
    holster.update(0.125, true);
    amounts.push(holster.amount);
  }
  assert.ok(amounts[0] < 0.1, 'starts slowly');
  assert.ok(amounts[4] - amounts[3] > amounts[0], 'faster in the middle');
  assert.ok(amounts.every((a, i) => a >= 0 && a <= 1 && (i === 0 || a >= amounts[i - 1])));
  assert.equal(amounts[7], 1);
});

test('a revive brings the weapon back over the raising time', () => {
  const holster = new WeaponHolster({ lower: 0.5, raise: 0.4 });
  run(holster, true, 1);
  run(holster, false, 0.2);
  assert.equal(holster.hidden, false);
  assert.equal(holster.active, true);
  run(holster, false, 0.2);
  assert.equal(holster.active, false);
  assert.deepEqual(holster.pose(), { drop: 0, tilt: 0 });
});

test('getting up halfway down turns back from where it was', () => {
  const holster = new WeaponHolster({ lower: 1, raise: 1 });
  run(holster, true, 0.3);
  const progress = holster.progress;
  holster.update(0.1, false);
  assert.ok(Math.abs(holster.progress - (progress - 0.1)) < 1e-9);
});

test('reset puts the weapon back in hand at once', () => {
  const holster = new WeaponHolster();
  run(holster, true, 1);
  holster.reset();
  assert.equal(holster.active, false);
  assert.deepEqual(holster.pose(), { drop: 0, tilt: 0 });
});

test('bad options are refused', () => {
  assert.throws(() => new WeaponHolster({ lower: 0 }), RangeError);
  assert.throws(() => new WeaponHolster({ raise: -1 }), RangeError);
  assert.throws(() => new WeaponHolster({ drop: -0.1 }), RangeError);
  assert.throws(() => new WeaponHolster({ tilt: NaN }), RangeError);
});
