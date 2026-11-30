import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeFrameTimes } from '../tools/playtest/frameTimes.mjs';

test('reports elapsed frame times and 1% low FPS from the slowest frames', () => {
  const result = summarizeFrameTimes([100, 0, Infinity, ...Array(197).fill(10), 60, 200]);
  assert.deepEqual(result, {
    averageMs: 11.65, p95Ms: 10, p99Ms: 60, low1Fps: 1000 / 150, frameCount: 200,
  });
});

test('handles short runs and runs with no valid samples', () => {
  assert.equal(summarizeFrameTimes([20]).low1Fps, 50);
  assert.deepEqual(summarizeFrameTimes([0, NaN]), {
    averageMs: null, p95Ms: null, p99Ms: null, low1Fps: null, frameCount: 0,
  });
});
