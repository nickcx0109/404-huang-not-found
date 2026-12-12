import test from 'node:test';
import assert from 'node:assert/strict';
import { FireCadence } from '../web/js/net/FireCadence.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { RemoteLoadout } from '../web/js/net/RemoteLoadout.js';
import { ActionForwarder } from '../web/js/net/ActionForwarder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { Rifle } from '../web/js/weapons/Rifle.js';

test('only guns loaded one round at a time fire during a reload', () => {
  assert.equal(new Revolver().firesDuringReload, true);
  assert.equal(new Shotgun().firesDuringReload, true);
  assert.equal(new Rifle().firesDuringReload, false);
});

test('WeaponSpecs and RemoteLoadout carry firesDuringReload to the online hand', () => {
  const specs = WeaponSpecs.standard();
  assert.equal(specs.get('revolver').firesDuringReload, true);
  assert.equal(specs.get('shotgun').firesDuringReload, true);
  assert.equal(specs.get('rifle').firesDuringReload, false);
  const loadout = new RemoteLoadout(specs);
  loadout.apply({ weapon: 'shotgun', slot: 0 }, 0);
  assert.equal(loadout.current.firesDuringReload, true);
});

test('FireCadence lets a round-by-round gun with a round in fire mid-reload', () => {
  const shotgun = { cooldownSeconds: 0.3, usesAmmo: true, firesDuringReload: true };
  const rifle = { cooldownSeconds: 0.095, usesAmmo: true, firesDuringReload: false };
  const cadence = new FireCadence();
  assert.equal(cadence.tryFire(0, shotgun, { ammo: 0, reloading: true }), false, 'nothing loaded yet');
  assert.equal(cadence.tryFire(0, shotgun, { ammo: null, reloading: true }), false, 'round count unknown');
  assert.equal(cadence.tryFire(0, shotgun, { ammo: 1, reloading: true }), true, 'one shell is already a shot');
  assert.equal(cadence.tryFire(0.1, shotgun, { ammo: 1, reloading: true }), false, 'still paced by the cooldown');
  assert.equal(cadence.tryFire(0.35, shotgun, { ammo: 1, reloading: true }), false, 'the shell in flight is spent');
  assert.equal(new FireCadence().tryFire(0, rifle, { ammo: 5, reloading: true }), false, 'a magazine gun waits');
});

test('online, pulling the trigger mid-reload of a revolver sends the shot', () => {
  const events = new EventBus();
  const specs = WeaponSpecs.standard();
  const loadout = new RemoteLoadout(specs);
  const sent = [];
  const fired = [];
  const view = { canAct: true, canUseWeapon: () => true, canHandleWeapons: true, ammo: 0, reserve: 30 };
  const forwarder = new ActionForwarder({ events, client: { action: kind => sent.push(kind) > 0 },
    ownerId: 'p1', loadout, cadence: new FireCadence(), view, now: () => 1 });
  events.on(EVENTS.WEAPON_FIRED, detail => fired.push(detail));

  loadout.apply({ weapon: 'revolver', slot: 0 }, 0);
  loadout.startReload('revolver', 3.8, 0);
  assert.equal(forwarder.fire(), false, 'an empty cylinder cannot fire');
  view.ammo = 1; // the server's round.loaded
  assert.equal(forwarder.fire(), true);
  assert.deepEqual(sent, ['fire']);
  assert.equal(fired.length, 1);
  assert.equal(fired[0].ammo, 0, 'the predicted shot spends the loaded round');
});
