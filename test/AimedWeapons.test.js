import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { SubmachineGun } from '../web/js/weapons/SubmachineGun.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Sniper } from '../web/js/weapons/Sniper.js';

function rays() {
  const seen = [];
  const ctx = {
    events: new EventBus(), time: 0, rng: () => 0.25, enemies: [],
    aim: { origin: { x: 0, y: 1, z: 0 }, direction: { x: 0, y: 0, z: -1 } },
    collision: { raycast(origin, { x, y, z }) {
      seen.push(2 * Math.hypot(x, y) / -z); // the fixed RNG samples half the cone radius
      return Infinity;
    } },
  };
  return { ctx, seen };
}

test('rifle, SMG and both pistols fire their specified hip and ADS cones', () => {
  for (const [Gun, hip, ads] of [[Rifle, 0.012, 0.006], [SubmachineGun, 0.027, 0.017],
    [Pistol, 0.008, 0.0035], [StarterPistol, 0.008, 0.0035]]) {
    const { ctx, seen } = rays();
    const gun = new Gun();
    assert.ok(gun.adsZoom > 1 && gun.adsZoom <= 1.15, Gun.name);
    assert.equal(gun.fire(ctx), true);
    ctx.time = 5;
    assert.equal(gun.fire(ctx, { aiming: true }), true);
    assert.ok(Math.abs(seen[0] - hip) < 1e-9, `${Gun.name} hip ${seen[0]}`);
    assert.ok(Math.abs(seen[1] - ads) < 1e-9, `${Gun.name} ADS ${seen[1]}`);
  }
  for (const gun of [new Shotgun(), new Revolver(), new Sniper()]) {
    assert.equal(gun.adsZoom, null);
    assert.deepEqual(gun.createShot(null, true), gun.createShot(null));
  }
});

test('pistol bloom carries across modes and drains back to the selected base spread', () => {
  const { ctx, seen } = rays();
  const pistol = new Pistol();
  for (const [time, aiming] of [[0, false], [0.4, true], [0.8, false], [5, true]]) {
    ctx.time = time;
    assert.equal(pistol.fire(ctx, { aiming }), true);
  }
  assert.deepEqual(seen.map(value => Number(value.toFixed(4))), [0.008, 0.0075, 0.016, 0.0035]);
});
