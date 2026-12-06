import test from 'node:test';
import assert from 'node:assert/strict';
import { NeverPausePolicy } from '../web/js/audio/NeverPausePolicy.js';
import { PausePolicy } from '../web/js/audio/PausePolicy.js';

test('never pauses, whether or not the mouse is locked', () => {
  const policy = new NeverPausePolicy();
  assert.equal(policy.paused(true), false);
  assert.equal(policy.paused(false), false);
});

test('has the same interface as PausePolicy', () => {
  assert.equal(typeof new NeverPausePolicy().paused, typeof new PausePolicy().paused);
});
