import test from 'node:test';
import assert from 'node:assert/strict';
import { StaminaMeter } from '../web/js/ui/hud/logic/StaminaMeter.js';

test('a full resting bar is not needed on screen, a sprinting or part-empty one is', () => {
  const meter = new StaminaMeter();
  assert.equal(meter.set(1, false, false), 'same');
  assert.equal(meter.needed, false);
  meter.set(1, false, true);
  assert.equal(meter.needed, true, 'sprinting at full');
  meter.set(0.6, false, false);
  assert.equal(meter.needed, true, 'part empty');
  assert.equal(meter.set(1, false, false), 'refilled');
  assert.equal(meter.needed, false);
});

test('StaminaMeter reports lock, unlock and the low warning', () => {
  const meter = new StaminaMeter();
  assert.equal(meter.set(0.5, false, true), 'moved');
  assert.equal(meter.tone, 'ok');
  meter.set(0.19, false, true);
  assert.equal(meter.low, true);
  assert.equal(meter.tone, 'low');
  assert.equal(meter.set(0, true, false), 'locked');
  assert.equal(meter.tone, 'locked');
  assert.equal(meter.set(0.1, true, false), 'moved');
  assert.equal(meter.set(0.35, false, false), 'unlocked');
  assert.equal(meter.tone, 'ok');
});

test('a locked bar at full stays on screen; values are clamped', () => {
  const meter = new StaminaMeter();
  meter.set(3, true);
  assert.equal(meter.ratio, 1);
  assert.equal(meter.full, false);
  assert.equal(meter.needed, true);
  meter.set(-1, false);
  assert.equal(meter.ratio, 0);
  assert.throws(() => meter.set(NaN, false), RangeError);
  assert.throws(() => new StaminaMeter({ lowRatio: 2 }), RangeError);
});
