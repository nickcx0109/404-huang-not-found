import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FrameTimeStats } from '../web/js/core/FrameTimeStats.js';

test('FrameTimeStats has no summary before sampling', () => {
  assert.equal(new FrameTimeStats().summary(), null);
});

test('FrameTimeStats includes stalls and uses nearest-rank p95', () => {
  const stats = new FrameTimeStats();
  stats.record(600, 80);
  for (let i = 0; i < 19; i++) stats.record(10, 40);
  assert.deepEqual(stats.summary(), {
    frames: 20,
    elapsedMs: 790,
    averageMs: 39.5,
    p95Ms: 10,
    worstMs: 600,
    averageDrawCalls: 42,
  });
});
