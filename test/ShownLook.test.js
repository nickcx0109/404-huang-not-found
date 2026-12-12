import test from 'node:test';
import assert from 'node:assert/strict';
import { shownLook } from '../web/js/player/ShownLook.js';
import { DownedCamera } from '../web/js/player/DownedCamera.js';
import { writeAimDirection } from '../web/js/player/AimDirection.js';

function controller(pitch = 0.1, yaw = 0.7) {
  const camera = {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  };
  return {
    camera, options: { eyeHeight: 1.7 }, pitch, yaw, viewPose: null,
    _syncCamera() {
      camera.position.y = this.options.eyeHeight;
      camera.rotation.set(this.pitch, this.yaw, 0);
      this.viewPose?.apply(camera, this);
    },
  };
}

/** The forward vector of a three.js camera with Euler order 'YXZ' (roll leaves it alone). */
function forward({ x: pitch, y: yaw }) {
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}

test('without a view pose the shown look is the controller itself', () => {
  const c = controller();
  assert.equal(shownLook(c), c);
});

test('with a view pose that has no shownLook it is still the controller', () => {
  const c = controller();
  c.viewPose = { apply() {} };
  assert.equal(shownLook(c), c);
});

test('lying, the shown look is what the camera shows, and the aim direction is the camera\'s forward', () => {
  const c = controller(0.1, 0.7);
  const view = new DownedCamera(c, () => true);
  for (let t = 0; t < 1; t += 0.05) { c._syncCamera(); view.update(0.05); }
  c._syncCamera();
  const look = shownLook(c);
  assert.ok(Math.abs(look.pitch - c.camera.rotation.x) < 1e-9);
  assert.ok(Math.abs(look.yaw - c.camera.rotation.y) < 1e-9);
  assert.ok(Math.abs(look.pitch - 0.1) > 0.3, 'not the controller\'s pitch');
  const direction = {};
  writeAimDirection(direction, look.yaw, look.pitch);
  const camera = forward({ x: c.camera.rotation.x, y: c.camera.rotation.y });
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(direction[axis] - camera[axis]) < 1e-9, axis);
});
