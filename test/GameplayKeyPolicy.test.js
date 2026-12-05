import test from 'node:test';
import assert from 'node:assert/strict';
import { allowsGameplayKey } from '../web/js/gameplayKeyPolicy.js';

test('play mode gates flashlight and bookmark shortcuts on pointer lock', () => {
  assert.equal(allowsGameplayKey('KeyF', { play: true, debug: false, pointerLocked: false }), false);
  assert.equal(allowsGameplayKey('KeyF', { play: true, debug: false, pointerLocked: true }), true);
  assert.equal(allowsGameplayKey('KeyB', { play: true, debug: true, pointerLocked: false }), false);
  assert.equal(allowsGameplayKey('KeyB', { play: true, debug: false, pointerLocked: true }), false);
  assert.equal(allowsGameplayKey('KeyB', { play: true, debug: true, pointerLocked: true }), true);
  assert.equal(allowsGameplayKey('KeyF', { play: false, debug: false, pointerLocked: false }), true);
});
