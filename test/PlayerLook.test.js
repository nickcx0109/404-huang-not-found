import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerController } from '../web/js/PlayerController.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { PlayerCombat } from '../web/js/player/PlayerCombat.js';
import { EVENTS } from '../web/js/game/events.js';
import { AimState } from '../web/js/weapons/AimState.js';
import { Rifle } from '../web/js/weapons/Rifle.js';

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
  const cleanup = [];
  t.after(() => {
    for (const dispose of cleanup) dispose();
    player.dispose();
    delete globalThis.document;
    delete globalThis.window;
  });
  return { player, doc, dom, camera, cleanup };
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

test('secondary release, lost mouseup, pause and blur all lower a held scope', t => {
  const { player, camera, doc, dom, cleanup } = setup(t);
  const events = new EventBus();
  const scope = new AimState({ events, ownerId: 'p1', loadout: { current: { scopeZoom: 3.5 } }, aimMode: () => 'hold' });
  const scopeView = { scope, drop: () => scope.cancel(), dispose() {} };
  const combat = new PlayerCombat(player, camera, { aim: { origin: {}, direction: {} }, events }, 'p1', null, scopeView);
  cleanup.push(() => combat.dispose());
  const mouse = (type, props) => window.dispatchEvent(Object.assign(new Event(type), props));
  let secondaryUses = 0;
  events.on(EVENTS.SECONDARY_REQUESTED, () => secondaryUses++);
  const hold = () => {
    mouse('mousedown', { button: 2 });
    mouse('mousemove', { buttons: 2 });
    assert.equal(scope.scoped, true);
  };

  hold();
  mouse('mouseup', { button: 2 });
  assert.equal(scope.scoped, false);
  hold();
  mouse('mousemove', { buttons: 0 });
  assert.equal(scope.scoped, false);
  hold();
  doc.pointerLockElement = null;
  doc.dispatchEvent(new Event('pointerlockchange'));
  assert.equal(scope.scoped, false);
  doc.pointerLockElement = dom;
  doc.dispatchEvent(new Event('pointerlockchange'));
  assert.equal(scope.scoped, false);
  hold();
  window.dispatchEvent(new Event('blur'));
  assert.equal(scope.scoped, false);
  assert.equal(secondaryUses, 4, 'only presses call the weapon secondary');
});

test('a held trigger sends the current ADS state with each automatic shot', t => {
  const { player, camera, cleanup } = setup(t);
  const events = new EventBus();
  const loadout = { current: new Rifle() };
  const scope = new AimState({ events, ownerId: 'p1', loadout, aimMode: () => 'hold' });
  const scopeView = { scope, drop: () => scope.cancel(), update: () => scope.update(), dispose() {} };
  const ctx = { aim: { origin: {}, direction: {} }, events, players: [{ id: 'p1', weapons: loadout }] };
  const combat = new PlayerCombat(player, camera, ctx, 'p1', null, scopeView);
  cleanup.push(() => combat.dispose());
  const mouse = (type, button) => window.dispatchEvent(Object.assign(new Event(type), { button }));
  const shots = [];
  events.on(EVENTS.FIRE_REQUESTED, request => shots.push(request.aiming === true));

  mouse('mousedown', 0);
  mouse('mousedown', 2);
  combat.update();
  mouse('mouseup', 2);
  combat.update();
  mouse('mouseup', 0);
  combat.update();
  assert.deepEqual(shots, [false, true, false]);
});

test('the downed primary button shouts once and cannot leave the gun firing after a revive', t => {
  const { player, camera, doc, dom, cleanup } = setup(t);
  const events = new EventBus();
  const me = { id: 'p1', downed: false, weapons: { current: new Rifle() } };
  const ctx = { aim: { origin: {}, direction: {} }, events, players: [me] };
  const combat = new PlayerCombat(player, camera, ctx, me.id);
  cleanup.push(() => combat.dispose());
  const click = () => window.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
  const requests = [];
  for (const name of [EVENTS.FIRE_REQUESTED, EVENTS.HELP_REQUESTED, EVENTS.PICKUP_REQUESTED, EVENTS.OBJECTIVE_REQUESTED]) {
    events.on(name, detail => requests.push([name, detail.ownerId]));
  }

  click();
  me.downed = true;
  combat.update();
  click();
  combat.update();
  doc.pointerLockElement = null;
  click();
  doc.pointerLockElement = dom;
  me.downed = false;
  combat.update();
  click();

  assert.deepEqual(requests, [
    [EVENTS.FIRE_REQUESTED, me.id], [EVENTS.HELP_REQUESTED, me.id], [EVENTS.FIRE_REQUESTED, me.id],
  ]);
});

test('mouse input keeps its sensitivity, scope and inversion, and resets its filter at relock', t => {
  const { player, doc, dom } = setup(t);
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const move = (movementX, movementY) => {
    doc.dispatchEvent(Object.assign(new Event('mousemove'), { movementX, movementY }));
  };
  player.lookScale = 0.5;
  player.invertY = true;
  const turn = player.options.sensitivity * player.lookScale;

  doc.dispatchEvent(new Event('pointerlockchange'));
  move(0, -700);
  assert.deepEqual([player.yaw, player.pitch], [0, 0]);
  move(200, -150);
  assert.deepEqual([player.yaw, player.pitch], [-200 * turn, -150 * turn]);
  now += 7;
  move(500, -400);
  const afterFlick = [-200 * turn - 500 * turn, -150 * turn - 400 * turn];
  assert.deepEqual([player.yaw, player.pitch], afterFlick);

  doc.pointerLockElement = null;
  doc.dispatchEvent(new Event('pointerlockchange'));
  move(30, 10);
  doc.pointerLockElement = dom;
  doc.dispatchEvent(new Event('pointerlockchange'));
  move(500, -400);
  assert.deepEqual([player.yaw, player.pitch], afterFlick);

  move(200, -150);
  const beforeHitch = [player.yaw, player.pitch];
  now += 200; // past the 150 ms window
  move(500, -400);
  assert.deepEqual([player.yaw, player.pitch], beforeHitch);
});
