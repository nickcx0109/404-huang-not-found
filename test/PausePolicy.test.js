import test from 'node:test';
import assert from 'node:assert/strict';
import { PausePolicy } from '../web/js/audio/PausePolicy.js';

test('sound pauses only when the mouse is free while the game runs', () => {
  let state = 'lobby';
  const policy = new PausePolicy(() => state);
  assert.equal(policy.paused(false), false, 'the menu keeps its music');
  for (state of ['playing', 'wave-break']) {
    assert.equal(policy.paused(false), true, state + ' with a free mouse is the pause menu');
    assert.equal(policy.paused(true), false);
  }
  for (state of ['game-over', 'victory', 'team-lobby', 'hero-select', 'starting', null]) {
    assert.equal(policy.paused(false), false, state + ' is not a pause');
  }
});

test('without a game state the old rule stays: a free mouse pauses', () => {
  const policy = new PausePolicy();
  assert.equal(policy.paused(false), true);
  assert.equal(policy.paused(true), false);
});
