import test from 'node:test';
import assert from 'node:assert/strict';
import { DownedCamera } from '../web/js/player/DownedCamera.js';

const DEGREES = Math.PI / 180;

/** Sets the camera the way PlayerController#_syncCamera does, then lets viewPose change it. */
function fakeController() {
  const camera = {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  };
  return {
    camera, options: { eyeHeight: 1.7 }, pitch: 0, yaw: 0.4, viewPose: null,
    _syncCamera() {
      camera.position.y = this.options.eyeHeight;
      camera.rotation.set(this.pitch, this.yaw, 0);
      this.viewPose?.apply(camera, this);
    },
  };
}

function frames(downedCamera, controller, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    controller._syncCamera();
    downedCamera.update(0.05);
  }
}

test('standing, the camera is left exactly as the controller set it', () => {
  const controller = fakeController();
  const downed = new DownedCamera(controller, () => false);
  assert.equal(controller.viewPose, downed);
  frames(downed, controller, 1);
  assert.equal(controller.camera.position.y, 1.7);
  assert.deepEqual([controller.camera.rotation.x, controller.camera.rotation.y, controller.camera.rotation.z], [0, 0.4, 0]);
});

test('down, the camera lies near the floor looking up, and the mouse turns it only within a quarter turn', () => {
  const controller = fakeController();
  const state = { down: true };
  const downed = new DownedCamera(controller, () => state.down);
  frames(downed, controller, 1);
  const camera = controller.camera;
  assert.ok(camera.position.y < 0.5, 'eye near the floor');
  assert.ok(Math.abs(camera.rotation.x - 40 * DEGREES) < 1e-9, 'looking up at the ceiling');
  assert.ok(camera.rotation.z !== 0, 'head tilted a little');
  controller.yaw += 2; // a big mouse turn while down
  downed.limitLook(controller);
  frames(downed, controller, 0.1);
  assert.ok(Math.abs(controller.yaw - (0.4 + 90 * DEGREES)) < 1e-9, 'held to the quarter turn, not turned all the way');

  state.down = false;
  frames(downed, controller, 1.5);
  controller._syncCamera();
  assert.equal(camera.position.y, 1.7);
  assert.equal(camera.rotation.x, 0);
  assert.equal(camera.rotation.z, 0);
  assert.ok(Math.abs(camera.rotation.y - 0.4) <= 90 * DEGREES + 1e-9, 'gets up facing about the way it fell');
});

test('dispose takes the hook off the controller', () => {
  const controller = fakeController();
  const downed = new DownedCamera(controller, () => true);
  frames(downed, controller, 1);
  downed.dispose();
  assert.equal(controller.viewPose, null);
  controller._syncCamera();
  assert.equal(controller.camera.position.y, 1.7);
});
