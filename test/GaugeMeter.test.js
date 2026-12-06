import test from 'node:test';
import assert from 'node:assert/strict';
import { GaugeMeter } from '../web/js/ui/hud/logic/GaugeMeter.js';

test('the ratio is value / max, clamped to 0..1 and rounded to the bar resolution', () => {
  const meter = new GaugeMeter();
  assert.equal(meter.ratioOf(500, 1000), 0.5);
  assert.equal(meter.ratioOf(1, 3), 0.333);
  assert.equal(meter.ratioOf(-5, 100), 0);
  assert.equal(meter.ratioOf(150, 100), 1);
  assert.equal(meter.ratioOf(10, 0), 0, 'a zero max shows an empty bar, not NaN');
  assert.equal(meter.ratioOf(NaN, 100), 0);
  assert.equal(meter.ratioOf(10, Infinity), 0);
  assert.equal(new GaugeMeter({ steps: 10 }).ratioOf(0.34, 1), 0.3);
  assert.throws(() => new GaugeMeter({ steps: 0 }), RangeError);
});

test('set() reports a drop only when the value goes down after a first reading', () => {
  const meter = new GaugeMeter();
  assert.equal(meter.set({ value: 1000, max: 1000, phase: 1 }), false, 'the first gauge is not a hit');
  assert.equal(meter.ratio, 1);
  assert.equal(meter.set({ value: 1000, max: 1000, phase: 1 }), false, 'unchanged');
  assert.equal(meter.set({ value: 900, max: 1000, phase: 1 }), true);
  assert.equal(meter.ratio, 0.9);
  assert.equal(meter.set({ value: 950, max: 1000, phase: 1 }), false, 'healing is not a hit');
  meter.reset();
  assert.equal(meter.set({ value: 100, max: 1000, phase: 1 }), false, 'after a reset the next reading is a first one');
});

test('the phase decides whether the bar is enraged; anything but 2 is the first phase', () => {
  const meter = new GaugeMeter();
  assert.equal(meter.enraged, false);
  meter.set({ value: 400, max: 1000, phase: 2 });
  assert.equal(meter.enraged, true);
  meter.set({ value: 400, max: 1000, phase: 7 });
  assert.equal(meter.enraged, false);
  meter.set({ value: 400, max: 1000, phase: 2 });
  meter.reset();
  assert.equal(meter.enraged, false);
});
