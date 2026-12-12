import test from 'node:test';
import assert from 'node:assert/strict';
import { DownedView } from '../web/js/player/DownedView.js';

const DEGREES = Math.PI / 180;

function run(view, seconds, downed, look) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    view.update(0.05, downed, look);
    if (look) view.limitLook(look);
  }
}

test('standing, the view is the look itself', () => {
  const view = new DownedView();
  const look = { pitch: 0.2, yaw: 1.1 };
  view.update(0.1, false);
  assert.equal(view.active, false);
  assert.deepEqual({ ...view.pose(look) }, { drop: 0, pitch: 0.2, yaw: 1.1, roll: 0 });
});

test('going down lowers the eye and tips the view up towards the ceiling over the fall time', () => {
  const view = new DownedView({ eyeHeight: 1.7, lyingEye: 0.3, roll: 9, fall: 0.6 });
  const look = { pitch: 0, yaw: 0.5 };
  run(view, 0.3, true, look);
  const half = { ...view.pose(look) };
  assert.ok(half.drop > 0.3 && half.drop < 1.1, 'half way down after half the fall');
  run(view, 0.3, true, look);
  const lying = view.pose(look);
  assert.ok(Math.abs(lying.drop - 1.4) < 1e-9);
  assert.ok(Math.abs(lying.pitch - 57 * DEGREES) < 1e-9);
  assert.ok(Math.abs(lying.roll - 9 * DEGREES) < 1e-9);
  assert.equal(lying.yaw, 0.5);
});

test('while down the look stays within a small range of where the player fell', () => {
  const view = new DownedView({ yawRange: 20, pitchRange: 8 });
  const look = { pitch: -0.1, yaw: 2 };
  run(view, 1, true, look);
  look.yaw += 3;
  look.pitch -= 1;
  view.limitLook(look);
  assert.ok(Math.abs(look.yaw - (2 + 20 * DEGREES)) < 1e-9);
  assert.ok(Math.abs(look.pitch - (-0.1 - 8 * DEGREES)) < 1e-9);
  // The small pitch range nudges the view around the up-look.
  const pose = view.pose(look);
  assert.ok(Math.abs(pose.pitch - (57 - 8) * DEGREES) < 1e-9);
});

test('the default range still lets the player look around while down', () => {
  const view = new DownedView();
  const look = { pitch: 0, yaw: 0 };
  run(view, 1, true, look);
  look.yaw = 60 * DEGREES;
  look.pitch = 20 * DEGREES;
  view.limitLook(look);
  assert.ok(Math.abs(look.yaw - 60 * DEGREES) < 1e-9, '60 degrees sideways is not held back');
  assert.ok(Math.abs(look.pitch - 20 * DEGREES) < 1e-9, '20 degrees up is not held back');
  look.yaw = 3;
  view.limitLook(look);
  assert.ok(Math.abs(look.yaw - 90 * DEGREES) < 1e-9);
});

test('getting up glides back to the standing view with the yaw the player had', () => {
  const view = new DownedView({ rise: 0.8 });
  const look = { pitch: 0.05, yaw: -1 };
  run(view, 1, true, look);
  run(view, 0.4, false, look);
  const rising = { ...view.pose(look) };
  assert.ok(rising.drop > 0 && rising.pitch > 0.05, 'still on the way up');
  // Standing again, the mouse is free: no more clamping.
  look.yaw += 3;
  view.limitLook(look);
  assert.equal(look.yaw, 2);
  run(view, 0.4, false, look);
  assert.equal(view.active, false);
  assert.equal(view.anchor, null);
  assert.deepEqual({ ...view.pose(look) }, { drop: 0, pitch: 0.05, yaw: 2, roll: 0 });
});

test('reset stands the view up at once', () => {
  const view = new DownedView();
  const look = { pitch: 0, yaw: 0 };
  run(view, 1, true, look);
  view.reset();
  assert.equal(view.active, false);
  assert.equal(view.pose(look).drop, 0);
});

test('refuses timings and heights that make no sense', () => {
  assert.throws(() => new DownedView({ fall: 0 }), RangeError);
  assert.throws(() => new DownedView({ eyeHeight: 0.2, lyingEye: 0.3 }), RangeError);
});

test('going down again while still getting up holds the look where the player fell this time', () => {
  const view = new DownedView({ yawRange: 20, rise: 0.8 });
  const look = { pitch: 0, yaw: 0 };
  run(view, 1, true, look);
  run(view, 0.2, false, look);
  assert.ok(view.active, 'still on the way up');
  look.yaw = 2; // turned round after the revive
  run(view, 0.1, true, look);
  assert.equal(look.yaw, 2, 'the new fall is the new centre: the view does not snap back to the old one');
});
