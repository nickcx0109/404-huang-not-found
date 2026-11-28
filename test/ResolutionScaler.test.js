import test from 'node:test';
import assert from 'node:assert/strict';
import { ResolutionScaler } from '../web/js/core/ResolutionScaler.js';

function sampleFrames(scaler, count, fps) {
  let changes = 0;
  for (let i = 0; i < count; i++) changes += Number(scaler.sample(1 / fps));
  return changes;
}

test('resolution drops only after sustained slow frames and stops at the floor', () => {
  const scaler = new ResolutionScaler();
  assert.equal(sampleFrames(scaler, 59, 30), 0);
  assert.equal(scaler.scale, 1);
  assert.equal(sampleFrames(scaler, 1, 30), 1);
  assert.equal(scaler.scale, 0.85);
  assert.equal(sampleFrames(scaler, 300, 30), 3);
  assert.equal(scaler.scale, 0.5);
});

test('the hysteresis band holds scale and recovery is slower than a drop', () => {
  const scaler = new ResolutionScaler();
  sampleFrames(scaler, 61, 30);
  assert.equal(sampleFrames(scaler, 500, 50), 0);
  assert.equal(sampleFrames(scaler, 299, 60), 0);
  assert.equal(sampleFrames(scaler, 2, 60), 1);
  assert.equal(scaler.scale, 1);
  assert.equal(sampleFrames(scaler, 600, 60), 0);
});

test('invalid frame times and pauses clear the current timing streak', () => {
  const scaler = new ResolutionScaler();
  for (const gap of [0, -1, 1, NaN, Infinity]) {
    sampleFrames(scaler, 50, 30);
    assert.equal(scaler.sample(gap), false);
    assert.equal(sampleFrames(scaler, 20, 30), 0);
    scaler.resetTiming();
  }
  assert.equal(scaler.scale, 1);
});
