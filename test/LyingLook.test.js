import test from 'node:test';
import assert from 'node:assert/strict';
import { LyingLook, DOWNED_LOOK, PINNED_LOOK } from '../web/js/player/LyingLook.js';

function look(state) {
  return new LyingLook({ downed: () => state.downed, pinned: () => state.pinned });
}

test('standing, the view does not lie and there is no range', () => {
  const standing = look({ downed: false, pinned: false });
  assert.equal(standing.lying, false);
  assert.equal(standing.range, null);
});

test('pinned, the view lies and the yaw is free', () => {
  const pinned = look({ downed: false, pinned: true });
  assert.equal(pinned.lying, true);
  assert.equal(pinned.range, PINNED_LOOK);
  assert.equal(PINNED_LOOK.yawRange, Infinity);
  assert.equal(PINNED_LOOK.pitchRange, DOWNED_LOOK.pitchRange);
});

test('downed, the view lies within a quarter turn each way', () => {
  const downed = look({ downed: true, pinned: false });
  assert.equal(downed.lying, true);
  assert.equal(downed.range, DOWNED_LOOK);
  assert.equal(DOWNED_LOOK.yawRange, 90);
});

test('downed and pinned together: downed wins', () => {
  assert.equal(look({ downed: true, pinned: true }).range, DOWNED_LOOK);
});

test('it follows the state as it changes', () => {
  const state = { downed: false, pinned: false };
  const lying = look(state);
  state.pinned = true;
  assert.equal(lying.range, PINNED_LOOK);
  state.pinned = false;
  assert.equal(lying.lying, false);
});
