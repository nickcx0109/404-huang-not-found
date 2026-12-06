import test from 'node:test';
import assert from 'node:assert/strict';
import { OutlinePulse } from '../web/js/views/outline/OutlinePulse.js';

test('OutlinePulse breathes between min and max while lit', () => {
  const pulse = new OutlinePulse({ min: 0.4, max: 0.85 });
  let low = Infinity;
  let high = -Infinity;
  for (let time = 0; time < 10; time += 0.01) {
    const opacity = pulse.opacity(time);
    low = Math.min(low, opacity);
    high = Math.max(high, opacity);
  }
  assert.ok(low >= 0.4 - 1e-9 && low < 0.41, 'dims to ' + low);
  assert.ok(high <= 0.85 + 1e-9 && high > 0.84, 'brightens to ' + high);
});

test('OutlinePulse holds a steady rest opacity when not lit', () => {
  const pulse = new OutlinePulse({ rest: 0.3 });
  assert.equal(pulse.opacity(0, false), 0.3);
  assert.equal(pulse.opacity(1.7, false, 2), 0.3);
});

test('OutlinePulse phase shifts the pulse so outlines do not blink in step', () => {
  const pulse = new OutlinePulse();
  assert.notEqual(pulse.opacity(0.4, true, 0), pulse.opacity(0.4, true, 1.5));
  assert.equal(pulse.opacity(0.4, true, 0), pulse.opacity(0.4));
});

test('OutlinePulse refuses ranges that make no sense', () => {
  assert.throws(() => new OutlinePulse({ min: 0.9, max: 0.5 }), RangeError);
  assert.throws(() => new OutlinePulse({ max: 1.2 }), RangeError);
  assert.throws(() => new OutlinePulse({ rest: -0.1 }), RangeError);
});
