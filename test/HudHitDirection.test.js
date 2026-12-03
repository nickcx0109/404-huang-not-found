import test from 'node:test';
import assert from 'node:assert/strict';
import { HitDirection } from '../web/js/ui/hud/logic/HitDirection.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' is not ' + expected);

test('HitDirection.angle is measured from where the player looks', () => {
  // yaw 0 looks toward -Z
  close(HitDirection.angle(0, 0, 0, 0, -5), 0);
  close(HitDirection.angle(0, 0, 0, 5, 0), Math.PI / 2);
  close(HitDirection.angle(0, 0, 0, -5, 0), -Math.PI / 2);
  close(Math.abs(HitDirection.angle(0, 0, 0, 0, 5)), Math.PI);
  // turned a quarter to the left the player looks toward -X: what was ahead is now on the right
  close(HitDirection.angle(0, 0, Math.PI / 2, 0, -5), Math.PI / 2);
  close(HitDirection.angle(0, 0, Math.PI / 2, -5, 0), 0);
  // only the offset from the player matters
  close(HitDirection.angle(10, -3, 0, 15, -3), Math.PI / 2);
});

test('HitDirection.share lights the side a hit comes from and splits a diagonal hit between two', () => {
  const shares = angle => Object.fromEntries(HitDirection.SIDES.map(side => [side.name, HitDirection.share(angle, side.angle)]));
  const left = shares(-Math.PI / 2);
  close(left.left, 1);
  assert.deepEqual([left.front, left.right, left.back], [0, 0, 0]);
  const right = shares(Math.PI / 2);
  close(right.right, 1);
  assert.deepEqual([right.front, right.left, right.back], [0, 0, 0]);
  close(shares(0).front, 1);
  close(shares(Math.PI).back, 1);
  close(shares(-Math.PI).back, 1);
  const frontRight = shares(Math.PI / 4);
  close(frontRight.front, Math.SQRT1_2);
  close(frontRight.right, Math.SQRT1_2);
  assert.deepEqual([frontRight.back, frontRight.left], [0, 0]);
  // Mostly from the left: a sliver of the top is below the cutoff and stays dark.
  assert.equal(HitDirection.share(-Math.PI / 2 + 0.2, 0), 0);
  assert.ok(HitDirection.share(-Math.PI / 2 + 0.2, -Math.PI / 2) > 0.95);
});
