import test from 'node:test';
import assert from 'node:assert/strict';
import { VolumeCurve } from '../web/js/audio/VolumeCurve.js';

test('a volume slider is silent at 0, full at 1 and squared in between', () => {
  const curve = new VolumeCurve();
  assert.equal(curve.gain(0), 0);
  assert.equal(curve.gain(1), 1);
  assert.equal(curve.gain(0.5), 0.25);
  const scaled = new VolumeCurve({ base: 1.5 });
  assert.equal(scaled.gain(1), 1.5);
  assert.equal(scaled.gain(0.5), 0.375);
});

test('louder slider positions always give more gain', () => {
  const curve = new VolumeCurve();
  let previous = -1;
  for (let step = 0; step <= 100; step++) {
    const gain = curve.gain(step / 100);
    assert.ok(gain > previous, 'step ' + step);
    previous = gain;
  }
});

test('slider values outside 0..1 are held to the ends', () => {
  const curve = new VolumeCurve();
  assert.equal(curve.gain(-0.5), 0);
  assert.equal(curve.gain(2), 1);
  assert.equal(curve.gain(Number.NaN), 0);
  assert.equal(curve.gain(undefined), 0);
});

test('a curve needs a positive exponent and a base of 0 or more', () => {
  assert.throws(() => new VolumeCurve({ exponent: 0 }), RangeError);
  assert.throws(() => new VolumeCurve({ base: -1 }), RangeError);
  assert.throws(() => new VolumeCurve({ exponent: Infinity }), RangeError);
});
