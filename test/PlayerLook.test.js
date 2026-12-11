import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerController } from '../web/js/PlayerController.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { PlayerCombat } from '../web/js/player/PlayerCombat.js';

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

test('camera shake clipped at either pitch limit never changes the stored aim', t => {
  const { player, camera } = setup(t);
  const aim = { origin: {}, direction: {} };
  const combat = new PlayerCombat(player, camera, { aim, events: new EventBus() }, 'p1');
  for (const sign of [-1, 1]) {
    player.setLook(0.5, sign * 64 * DEGREES);
    player.setViewShake(sign * 4 * DEGREES, 0.1);
    assert.equal(camera.rotation.x, sign * 65 * DEGREES);
    assert.equal(camera.rotation.y, 0.6);
    combat.updateAim();
    assert.equal(aim.direction.y, Math.sin(sign * 64 * DEGREES));

    player.nudge(sign * 0.5 * DEGREES, 0.2);
    player.setViewShake(0, 0);
    assert.equal(camera.rotation.x, sign * 64 * DEGREES + sign * 0.5 * DEGREES);
    assert.equal(camera.rotation.y, 0.7);
    assert.equal(camera.rotation.x, player.pitch);
    assert.equal(camera.rotation.y, player.yaw);
  }
  combat.dispose();
});
