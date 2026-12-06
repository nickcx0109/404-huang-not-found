import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NeverPausePolicy } from '../web/js/audio/NeverPausePolicy.js';
import { PausePolicy } from '../web/js/audio/PausePolicy.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('never pauses, whether or not the mouse is locked', () => {
  const policy = new NeverPausePolicy();
  assert.equal(policy.paused(true), false);
  assert.equal(policy.paused(false), false);
});

test('has the same interface as PausePolicy', () => {
  assert.equal(typeof new NeverPausePolicy().paused, typeof new PausePolicy().paused);
});

test('OnlineMode injects NeverPausePolicy, installAudio keeps PausePolicy as the default', () => {
  assert.match(read('../web/js/play/OnlineMode.js'), /pausePolicy:\s*new NeverPausePolicy\(\)/);
  assert.match(read('../web/js/audio/installAudio.js'), /pausePolicy \?\? new PausePolicy\(/);
});

test('single player never gets NeverPausePolicy', () => {
  assert.doesNotMatch(read('../web/js/play/LocalMode.js') + read('../web/js/play/installGameplay.js'), /NeverPausePolicy/);
});

test('the music ducks on the same rule as the sound: the policy decides, not the raw mouse lock', () => {
  const locked = (policy, rawLocked) => !policy.paused(rawLocked);
  const running = new PausePolicy(() => 'playing');
  assert.equal(locked(running, false), false, 'single player: a free mouse is the pause');
  assert.equal(locked(running, true), true);
  assert.equal(locked(new NeverPausePolicy(), false), true, 'online: a free mouse is not a pause');
});
