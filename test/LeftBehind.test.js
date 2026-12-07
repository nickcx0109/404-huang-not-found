import test from 'node:test';
import assert from 'node:assert/strict';
import { LeftBehind } from '../web/js/game/LeftBehind.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { PickupField } from '../web/js/pickups/PickupField.js';
import { LoadoutHolder } from '../web/js/weapons/LoadoutHolder.js';
import { createWeaponCatalog } from '../web/js/game/createSession.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Bat } from '../web/js/weapons/Bat.js';

const catalog = createWeaponCatalog();

/** A player with the starting pistol and bat plus whatever `extra` catalog items, at (2, 3). */
function player(extra = [], events = new EventBus()) {
  const weapons = new LoadoutHolder('p3', events);
  weapons.add(new StarterPistol());
  weapons.add(new Bat());
  for (const id of extra) weapons.equip(catalog.create(id));
  return { id: 'p3', position: { x: 2, y: 0, z: 3 }, weapons };
}

test('LoadoutHolder.keeps names the pistol and bat slots only', () => {
  assert.equal(LoadoutHolder.keeps('sidearm'), true);
  assert.equal(LoadoutHolder.keeps('melee'), true);
  for (const slot of ['primary', 'special', 'throwable', 'healing', 'booster']) assert.equal(LoadoutHolder.keeps(slot), false, slot);
});

test('LoadoutHolder.release empties a slot, lets go of the weapon and takes the next one in hand', () => {
  const holder = player(['rifle']).weapons;
  assert.equal(holder.current.id, 'rifle');
  const rifle = holder.release('primary');
  assert.equal(rifle.id, 'rifle');
  assert.equal(rifle.ownerId, null, 'dropped');
  assert.equal(holder.inSlot('primary'), null);
  assert.ok(holder.current, 'something else is in hand');
  assert.notEqual(holder.current, rifle);
  assert.equal(holder.release('primary'), null, 'an empty slot gives nothing');
});

test('PickupField.place adds a new pickup with a fresh id that E can take', () => {
  const field = new PickupField(catalog, []);
  const first = field.place(catalog.create('rifle'), { x: 1, z: 2 });
  const second = field.place(catalog.create('shotgun'), { x: 1, z: 2 }, 0.8);
  assert.deepEqual(field.pickups, [first, second]);
  assert.equal(first.id, 'dropped-1');
  assert.equal(second.id, 'dropped-2');
  assert.equal(second.radius, 0.8);
  assert.deepEqual(first.position, { x: 1, y: 0, z: 2 });
  assert.throws(() => field.place({ id: 'nonsense' }, { x: 0, z: 0 }), RangeError);
  const taker = player();
  taker.position = { x: 1, y: 0, z: 2 };
  taker.body = { radius: 0.4 };
  const events = new EventBus();
  assert.equal(field.take(taker, { events }), true);
  assert.ok(['rifle', 'shotgun'].includes(taker.weapons.inSlot('primary').id));
});

test('LeftBehind lays down everything but the pistol and the bat, round the spot, and announces each', () => {
  const events = new EventBus();
  const seen = [];
  events.on(EVENTS.WEAPON_DROPPED, event => seen.push(event));
  const leaving = player(['rifle', 'katana', 'bandage'], events);
  const field = new PickupField(catalog, []);
  const placed = new LeftBehind().drop(leaving, field, events);
  assert.deepEqual(placed.map(pickup => pickup.weapon.id), ['rifle', 'katana', 'bandage']);
  assert.deepEqual(field.pickups, placed);
  assert.deepEqual(seen, placed.map(pickup => ({ ownerId: 'p3', pickupId: pickup.id, weaponId: pickup.weapon.id })));
  for (const pickup of placed) {
    const off = Math.hypot(pickup.position.x - 2, pickup.position.z - 3);
    assert.ok(Math.abs(off - LeftBehind.SPREAD) < 1e-9, `${pickup.weapon.id} lies ${off} m off`);
    assert.equal(pickup.weapon.ownerId, null);
  }
  assert.equal(leaving.weapons.inSlot('sidearm').id, 'pistol', 'the pistol goes with it');
  assert.equal(leaving.weapons.inSlot('melee').id, 'bat');
  assert.equal(leaving.weapons.inSlot('primary'), null);
});

test('LeftBehind puts one thing where the player stood, and falls back there when a wall is in the way', () => {
  const field = new PickupField(catalog, []);
  const [rifle] = new LeftBehind().drop(player(['rifle']), field, null);
  assert.deepEqual(rifle.position, { x: 2, y: 0, z: 3 });
  const walled = new LeftBehind({ lineFree: () => false }).drop(player(['rifle', 'katana']), field, null);
  for (const pickup of walled) assert.deepEqual(pickup.position, { x: 2, y: 0, z: 3 });
});

test('LeftBehind with nothing to give, or no field, lays nothing down', () => {
  const field = new PickupField(catalog, []);
  assert.deepEqual(new LeftBehind().drop(player(), field, new EventBus()), []);
  assert.deepEqual(field.pickups, []);
  assert.deepEqual(new LeftBehind().drop(player(['rifle']), null, null), []);
  assert.deepEqual(new LeftBehind().drop(null, field, null), []);
});
