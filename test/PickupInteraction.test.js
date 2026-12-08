import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { Bandage } from '../web/js/weapons/Bandage.js';
import { LoadoutHolder } from '../web/js/weapons/LoadoutHolder.js';
import { WeaponCatalog } from '../web/js/pickups/WeaponCatalog.js';
import { WeaponPickup } from '../web/js/pickups/WeaponPickup.js';
import { PickupField } from '../web/js/pickups/PickupField.js';
import { AmmoCrate } from '../web/js/pickups/AmmoCrate.js';
import { AmmoCrateField } from '../web/js/pickups/AmmoCrateField.js';
import { InteractionList } from '../web/js/pickups/InteractionList.js';
import { PickupInteraction } from '../web/js/pickups/PickupInteraction.js';
import { EVENTS } from '../web/js/game/events.js';

function createPlayer(events, x = 0, z = 0) {
  const player = new CombatPlayer('p1', { x, z }, events, new LoadoutHolder('p1', events));
  player.weapons.add(new StarterPistol());
  player.weapons.add(new Bat());
  return player;
}

function createCatalog() {
  return new WeaponCatalog()
    .register('rifle', { create: () => new Rifle(), name: 'RIFLE' })
    .register('bandage', { create: () => new Bandage(), name: 'BANDAGE', pool: 'healing' });
}

test('PickupInteraction extends InteractionList and exposes weaponPickups and ammoCrates by name', () => {
  const weaponPickups = new PickupField(createCatalog(), []);
  const ammoCrates = new AmmoCrateField([]);
  const interaction = new PickupInteraction({ weaponPickups, ammoCrates });
  assert.ok(interaction instanceof InteractionList);
  assert.equal(interaction.weaponPickups, weaponPickups);
  assert.equal(interaction.ammoCrates, ammoCrates);
  assert.deepEqual(interaction.parts, [weaponPickups, ammoCrates]);
});

test('Ground pickups take priority over ammo crates for both offerFor and take when both are in reach', () => {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const player = createPlayer(events, 0, 0);
  const pistol = player.weapons.inSlot('sidearm');
  pistol.ammo = 2;

  // Even when the ammo crate is closer than the ground weapon, the weapon pickup still wins.
  const weaponPickups = new PickupField(createCatalog(), [
    new WeaponPickup('gun_spot', { x: 0.8, z: 0 }, new Rifle(), 1.2),
  ]);
  const ammoCrates = new AmmoCrateField([
    new AmmoCrate('ammo_spot', { x: 0.2, z: 0 }, { radius: 1.2, cooldownSeconds: 60 }),
  ]);
  const interaction = new PickupInteraction({ weaponPickups, ammoCrates });

  const picked = [];
  const refilled = [];
  events.on(EVENTS.WEAPON_PICKED_UP, detail => picked.push(detail));
  events.on(EVENTS.AMMO_REFILLED, detail => refilled.push(detail));

  const out = {};
  const firstOffer = interaction.offerFor(player, out, 0);
  assert.equal(firstOffer, out);
  assert.equal(firstOffer.name, 'RIFLE');
  assert.equal(firstOffer.verb, 'PICK UP');

  assert.equal(interaction.take(player, ctx), true);
  assert.equal(player.weapons.inSlot('primary').id, 'rifle');
  assert.equal(picked.length, 1);
  assert.equal(refilled.length, 0, 'ammo crate was not used while a pickup was available');
  assert.equal(pistol.ammo, 2);
  assert.equal(ammoCrates.crates[0].ready(0), true);

  // Once the ground spot is empty, the ammo crate answers.
  const secondOffer = interaction.offerFor(player, {}, 0);
  assert.equal(secondOffer.name, 'AMMO');
  assert.equal(secondOffer.verb, 'REFILL');
  assert.equal(interaction.take(player, ctx), true);
  assert.equal(pistol.ammo, pistol.magazine);
  assert.equal(refilled.length, 1);
});

test('Falls back to ammoCrates with time forwarding, and returns null/false when out of reach', () => {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const player = createPlayer(events, 5, 0);
  const pistol = player.weapons.inSlot('sidearm');
  pistol.ammo = 1;

  const weaponPickups = new PickupField(createCatalog(), [
    new WeaponPickup('gun_far', { x: -5, z: 0 }, new Rifle(), 1.2),
  ]);
  const ammoCrates = new AmmoCrateField([
    new AmmoCrate('ammo_near', { x: 5.5, z: 0 }, { radius: 1.2, cooldownSeconds: 60 }),
  ]);
  const interaction = new PickupInteraction({ weaponPickups, ammoCrates });

  assert.equal(interaction.offerFor(player, {}, 0).name, 'AMMO');
  assert.equal(interaction.take(player, ctx), true);

  pistol.ammo = 0;
  const coolingOffer = interaction.offerFor(player, {}, 20);
  assert.equal(coolingOffer.name, 'AMMO');
  assert.equal(coolingOffer.note, 'READY IN 40s');
  ctx.time = 20;
  assert.equal(interaction.take(player, ctx), false);

  player.position.x = 20;
  assert.equal(interaction.offerFor(player, {}, 60), null);
  ctx.time = 60;
  assert.equal(interaction.take(player, ctx), false);
});

test('Short-circuits ammoCrates when weaponPickups handles the call, and forwards arguments on fallback', () => {
  const calls = [];
  const fakePlayer = { id: 'p1' };
  const fakeCtx = { time: 12 };
  const sharedOut = {};

  let pickupOffer = { name: 'RIFLE' };
  let pickupTaken = true;
  const weaponPickups = {
    offerFor(player, out, time) {
      calls.push(['weapon.offerFor', player, out, time]);
      return pickupOffer;
    },
    take(player, ctx) {
      calls.push(['weapon.take', player, ctx]);
      return pickupTaken;
    },
  };
  const ammoCrates = {
    offerFor(player, out, time) {
      calls.push(['ammo.offerFor', player, out, time]);
      return { name: 'AMMO', time };
    },
    take(player, ctx) {
      calls.push(['ammo.take', player, ctx]);
      return true;
    },
  };

  const interaction = new PickupInteraction({ weaponPickups, ammoCrates });
  assert.equal(interaction.offerFor(fakePlayer, sharedOut, 5), pickupOffer);
  assert.equal(interaction.take(fakePlayer, fakeCtx), true);
  assert.deepEqual(calls.map(entry => entry[0]), ['weapon.offerFor', 'weapon.take']);

  calls.length = 0;
  pickupOffer = null;
  pickupTaken = false;
  assert.deepEqual(interaction.offerFor(fakePlayer, sharedOut, 9), { name: 'AMMO', time: 9 });
  assert.equal(interaction.take(fakePlayer, fakeCtx), true);
  assert.deepEqual(calls, [
    ['weapon.offerFor', fakePlayer, sharedOut, 9],
    ['ammo.offerFor', fakePlayer, sharedOut, 9],
    ['weapon.take', fakePlayer, fakeCtx],
    ['ammo.take', fakePlayer, fakeCtx],
  ]);
});

test('Omitting or passing null for one side keeps the other side functional', () => {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const player = createPlayer(events, 0, 0);
  player.weapons.inSlot('sidearm').ammo = 1;

  const ammoCrates = new AmmoCrateField([
    new AmmoCrate('ammo_spot', { x: 0.2, z: 0 }, { radius: 1.2, cooldownSeconds: 60 }),
  ]);
  const onlyAmmo = new PickupInteraction({ weaponPickups: null, ammoCrates });
  assert.equal(onlyAmmo.weaponPickups, null);
  assert.equal(onlyAmmo.ammoCrates, ammoCrates);
  assert.equal(onlyAmmo.offerFor(player, {}, 0).name, 'AMMO');
  assert.equal(onlyAmmo.take(player, ctx), true);

  const weaponPickups = new PickupField(createCatalog(), [
    new WeaponPickup('gun_spot', { x: 0.2, z: 0 }, new Rifle(), 1.2),
  ]);
  const onlyWeapons = new PickupInteraction({ weaponPickups, ammoCrates: undefined });
  assert.equal(onlyWeapons.weaponPickups, weaponPickups);
  assert.equal(onlyWeapons.ammoCrates, undefined);
  assert.equal(onlyWeapons.offerFor(player, {}, 0).name, 'RIFLE');
  assert.equal(onlyWeapons.take(player, ctx), true);

  const empty = new PickupInteraction({});
  assert.equal(empty.offerFor(player, {}, 0), null);
  assert.equal(empty.take(player, ctx), false);
});

test('Full-stack pickup overlapping a usable ammo crate offers the ammo crate to match take', () => {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const player = createPlayer(events, 0, 0);
  player.weapons.equip(new Bandage({ count: 2 }));
  const pistol = player.weapons.inSlot('sidearm');
  pistol.ammo = 2;

  const weaponPickups = new PickupField(createCatalog(), [
    new WeaponPickup('med_spot', { x: 0.3, z: 0 }, new Bandage(), 1.2),
  ]);
  const ammoCrates = new AmmoCrateField([
    new AmmoCrate('ammo_spot', { x: 0.3, z: 0 }, { radius: 1.2, cooldownSeconds: 60 }),
  ]);
  const interaction = new PickupInteraction({ weaponPickups, ammoCrates });

  const out = {};
  const offer = interaction.offerFor(player, out, 0);
  assert.equal(offer, out);
  assert.equal(offer.name, 'AMMO');
  assert.equal(offer.verb, 'REFILL');
  assert.equal(offer.swap, false);
  assert.equal(offer.full, false);
  assert.equal(offer.note, null);

  // PickupField.take returns false when full, so InteractionList continues to ammoCrates.
  assert.equal(interaction.take(player, ctx), true);
  assert.equal(pistol.ammo, pistol.magazine);
  assert.equal(player.weapons.inSlot('healing').count, 2);
});

test('Full-stack pickup overlapping an unusable ammo crate shows FULL on offerFor and take returns false', () => {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const player = createPlayer(events, 0, 0);
  player.weapons.equip(new Bandage({ count: 2 }));

  const weaponPickups = new PickupField(createCatalog(), [
    new WeaponPickup('med_spot', { x: 0.3, z: 0 }, new Bandage(), 1.2),
  ]);
  const ammoCrates = new AmmoCrateField([
    new AmmoCrate('ammo_spot', { x: 0.3, z: 0 }, { radius: 1.2, cooldownSeconds: 60 }),
  ]);
  const interaction = new PickupInteraction({ weaponPickups, ammoCrates });

  // Both bandage stack and gun ammo are full.
  const out = {};
  const fullOffer = interaction.offerFor(player, out, 0);
  assert.equal(fullOffer, out);
  assert.equal(fullOffer.name, 'BANDAGE');
  assert.equal(fullOffer.full, true);
  assert.equal(fullOffer.note, 'FULL');
  assert.equal(interaction.take(player, ctx), false);

  // When ammo is spent and crate is used once, cooling-down crate + full bandage also stays FULL.
  const pistol = player.weapons.inSlot('sidearm');
  pistol.ammo = 2;
  assert.equal(interaction.take(player, ctx), true);
  pistol.ammo = 1;
  ctx.time = 10;
  const coolingOffer = interaction.offerFor(player, {}, 10);
  assert.equal(coolingOffer.name, 'BANDAGE');
  assert.equal(coolingOffer.full, true);
  assert.equal(coolingOffer.note, 'FULL');
  assert.equal(interaction.take(player, ctx), false);

  // Once the crate cools down, offerFor switches back to REFILL AMMO.
  const readyOffer = interaction.offerFor(player, undefined, 60);
  assert.equal(readyOffer.name, 'AMMO');
  assert.equal(readyOffer.verb, 'REFILL');
  assert.equal(readyOffer.full, false);
  assert.equal(readyOffer.note, null);
});

test('lasts are asked after the extras, the guns and the ammo', () => {
  const events = new EventBus();
  const ctx = { events, time: 0 };
  const player = createPlayer(events, 0, 0);
  const calls = [];
  const part = (name, answers) => ({
    offerFor: (_player, out) => { calls.push(`offer:${name}`); return answers ? Object.assign(out, { verb: name }) : null; },
    take: () => { calls.push(`take:${name}`); return answers; },
  });
  const interaction = new PickupInteraction({
    weaponPickups: part('guns', false), ammoCrates: part('ammo', false), extras: [part('extra', false)], lasts: [part('last', true)],
  });
  assert.equal(interaction.offerFor(player, {}, 0).verb, 'last');
  assert.equal(interaction.take(player, ctx), true);
  assert.deepEqual(calls.filter(c => c.startsWith('take:')), ['take:extra', 'take:guns', 'take:ammo', 'take:last']);

  const busy = new PickupInteraction({
    weaponPickups: part('guns', true), ammoCrates: part('ammo', false), lasts: [part('last', true)],
  });
  calls.length = 0;
  assert.equal(busy.offerFor(player, {}, 0).verb, 'guns');
  assert.equal(busy.take(player, ctx), true);
  assert.deepEqual(calls.filter(c => c.startsWith('take:')), ['take:guns'], 'a gun on the ground wins over the last resort');
});
