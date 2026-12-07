import test from 'node:test';
import assert from 'node:assert/strict';
import { DownedHolster } from '../web/js/views/weapons/DownedHolster.js';
import { WeaponHolster } from '../web/js/player/WeaponHolster.js';

/** The part of FirstPersonWeapon/WeaponRig DownedHolster touches, set the way WeaponRig leaves it. */
function fakeWeapon() {
  return {
    visible: true,
    rig: { camera: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }, scene: { visible: true } },
  };
}

function frames(holster, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) holster.update(0.05);
}

test('standing, the weapon is left exactly as it is', () => {
  const weapon = fakeWeapon();
  weapon.rig.camera.position.y = 0.123;
  const holster = new DownedHolster(() => weapon, () => false);
  frames(holster, 1);
  assert.equal(weapon.rig.camera.position.y, 0.123);
  assert.equal(weapon.rig.scene.visible, true);
});

test('downed, the weapon sinks out of view and its scene stops drawing; revived, it comes back', () => {
  const weapon = fakeWeapon();
  let downed = true;
  const holster = new DownedHolster(() => weapon, () => downed, new WeaponHolster({ lower: 0.5, raise: 0.5, drop: 0.5, tilt: 30 }));
  frames(holster, 0.25);
  assert.ok(weapon.rig.camera.position.y > 0 && weapon.rig.camera.position.y < 0.5);
  assert.ok(weapon.rig.camera.rotation.x > 0);
  assert.equal(weapon.rig.scene.visible, true, 'still visible on the way down');
  frames(holster, 0.5);
  assert.equal(weapon.rig.camera.position.y, 0.5);
  assert.equal(weapon.rig.scene.visible, false);
  assert.equal(weapon.visible, true, 'the scope keeps its own switch');
  downed = false;
  frames(holster, 0.05);
  assert.equal(weapon.rig.scene.visible, true);
  frames(holster, 0.5);
  assert.equal(weapon.rig.camera.position.y, 0);
  assert.equal(weapon.rig.camera.rotation.x, 0);
});

test('a weapon that loads while the player is down shows up already put away', () => {
  let weapon = null;
  const holster = new DownedHolster(() => weapon, () => true);
  frames(holster, 1);
  weapon = fakeWeapon();
  holster.update(0.05);
  assert.equal(weapon.rig.scene.visible, false);
  assert.ok(weapon.rig.camera.position.y > 0);
});

test('dispose puts the weapon back in hand', () => {
  const weapon = fakeWeapon();
  const holster = new DownedHolster(() => weapon, () => true);
  frames(holster, 1);
  holster.dispose();
  assert.equal(weapon.rig.camera.position.y, 0);
  assert.equal(weapon.rig.camera.rotation.x, 0);
  assert.equal(weapon.rig.scene.visible, true);
});
