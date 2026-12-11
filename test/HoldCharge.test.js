import test from 'node:test';
import assert from 'node:assert/strict';
import { HoldCharge } from '../web/js/cutscenes/logic/HoldCharge.js';

test('HoldCharge fills while held and empties when let go', () => {
  const charge = new HoldCharge(2);
  assert.equal(charge.progress(10), 0);
  charge.press(10);
  charge.press(11); // a second press must not start over
  assert.equal(charge.progress(11), 0.5);
  assert.equal(charge.progress(15), 1);
  charge.release();
  assert.equal(charge.holding, false);
  assert.equal(charge.progress(15), 0);
  assert.throws(() => new HoldCharge(0), RangeError);
});
