import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerController } from '../web/js/PlayerController.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';

const DEGREES = Math.PI / 180;

function setup(t) {
  const dom = new EventTarget();
  const doc = Object.assign(new EventTarget(), { pointerLockElement: dom });
  globalThis.document = doc;
  globalThis.window = new EventTarget();
  const vector = () => ({
    x: 0, y: 0, z: 0,
    set(x, y, z) { Object.assign(this, { x, y, z }); },
  });
  const camera = { position: vector(), rotation: vector() };
  const player = new PlayerController(camera, dom, new CollisionWorld());
  t.after(() => {
    player.dispose();
    delete globalThis.document;
    delete globalThis.window;
  });
  return { player, doc, camera };
}

test('mouse look and permanent recoil share a ±65° pitch limit', t => {
  const { player } = setup(t);
  player.setLook(0, 64 * DEGREES);
  player.nudge(2 * DEGREES, 0.1);
  assert.equal(player.pitch, 65 * DEGREES);
  assert.equal(player.yaw, 0.1);
  player._look(0, 10);
  assert.equal(player.pitch, 65 * DEGREES - 10 * player.options.sensitivity);

  player.setLook(0.5, -64 * DEGREES);
  player._look(0, 20);
  assert.equal(player.pitch, -65 * DEGREES);
  player.nudge(-2 * DEGREES, -0.1);
  assert.equal(player.pitch, -65 * DEGREES);
  assert.equal(player.yaw, 0.4);
});
