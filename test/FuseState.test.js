import test from 'node:test';
import assert from 'node:assert/strict';
import { FuseState } from '../web/js/enemies/FuseState.js';

test('a fuse lights once and is ready only when its seconds have passed', () => {
  const fuse = new FuseState(0.7);
  assert.equal(fuse.burning, false);
  assert.equal(fuse.ready(10), false, 'an unlit fuse is never ready');
  assert.equal(fuse.ignite(10), true);
  assert.equal(fuse.burning, true);
  assert.equal(fuse.ignite(10.2), false, 'lighting it again does not restart the countdown');
  assert.equal(fuse.ready(10.69), false);
  assert.equal(fuse.ready(10.7), true);
});

test('a fuse detonates once, only while burning, and cannot be lit again until reset', () => {
  const fuse = new FuseState(0.7);
  assert.equal(fuse.detonate(), false, 'an unlit fuse does not go off');
  fuse.ignite(0);
  assert.equal(fuse.detonate(), true, 'cut short before its time, e.g. when the owner is killed');
  assert.equal(fuse.detonated, true);
  assert.equal(fuse.burning, false);
  assert.equal(fuse.detonate(), false);
  assert.equal(fuse.ignite(1), false);
  fuse.reset();
  assert.equal(fuse.detonated, false);
  assert.equal(fuse.ignite(2), true);
});
