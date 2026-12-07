import test from 'node:test';
import assert from 'node:assert/strict';
import { RimScale } from '../web/js/views/outline/RimScale.js';

test('RimScale keeps about the same rim in metres on a small and a mid-sized model', () => {
  const rim = new RimScale({ metres: 0.08, min: 1.02, max: 1.25 });
  const barrel = rim.scaleFor({ x: 0.6, y: 0.9, z: 0.6 });
  // The rim on the largest side: (scale - 1) * size / 2.
  assert.ok(Math.abs((barrel - 1) * 0.9 / 2 - 0.08) < 1e-9);
  const door = rim.scaleFor({ x: 2, y: 2.4, z: 0.2 });
  assert.ok(Math.abs((door - 1) * 2.4 / 2 - 0.08) < 1e-9);
});

test('RimScale does not let a big prop shrink its rim to nothing or a tiny one grow huge', () => {
  const rim = new RimScale({ metres: 0.08, min: 1.02, max: 1.25 });
  assert.equal(rim.scaleFor({ x: 30, y: 1, z: 30 }), 1.02);
  assert.equal(rim.scaleFor({ x: 0.05, y: 0.01, z: 0.08 }), 1.25);
});

test('RimScale falls back to its largest scale for an empty or broken box', () => {
  const rim = new RimScale();
  assert.equal(rim.scaleFor({}), rim.max);
  assert.equal(rim.scaleFor({ x: -Infinity, y: -Infinity, z: -Infinity }), rim.max);
  assert.equal(rim.scaleFor({ x: Infinity, y: 1, z: 1 }), rim.max);
  assert.equal(rim.scaleFor(), rim.max);
});

test('RimScale refuses settings that make no sense', () => {
  assert.throws(() => new RimScale({ metres: 0 }), RangeError);
  assert.throws(() => new RimScale({ min: 0.9 }), RangeError);
  assert.throws(() => new RimScale({ min: 1.3, max: 1.1 }), RangeError);
});
