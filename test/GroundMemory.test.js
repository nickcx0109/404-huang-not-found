import test from 'node:test';
import assert from 'node:assert/strict';
import { GroundMemory } from '../web/js/pickups/GroundMemory.js';
import { PickupField } from '../web/js/pickups/PickupField.js';
import { createWeaponCatalog } from '../web/js/game/createSession.js';

const markers = [
  { id: 'gun_1', type: 'weapon', item: 'rifle', x: 1, z: 2 },
  { id: 'med_1', type: 'healing', item: 'bandage', x: 3, z: 4 },
  { id: 'nade_1', type: 'throwable', item: 'grenade', x: 5, z: 6 },
];

/** Just what GroundMemory reads of a GameSession: its level's name and its PickupField. */
function floor(name, catalog = createWeaponCatalog()) {
  const field = PickupField.fromLevel({ markers }, catalog);
  return { context: { level: { name } }, pickups: { weaponPickups: field }, field };
}
const byId = (session, id) => session.field.pickups.find(pickup => pickup.id === id);

test('GroundMemory keeps a taken pickup gone when the floor is built again', () => {
  const left = floor('ch3_1f');
  byId(left, 'med_1').swap(null);
  const memory = new GroundMemory().remember(left);
  const back = floor('ch3_1f');
  assert.equal(memory.restore(back), true);
  assert.equal(byId(back, 'med_1').empty, true, 'the bandage that was taken does not come back');
  assert.equal(byId(back, 'gun_1').weapon.id, 'rifle', 'what nobody took still lies there');
  assert.equal(byId(back, 'nade_1').weapon.id, 'grenade');
});

test('GroundMemory puts back the weapon a player left in a swap, with its own rounds', () => {
  const left = floor('ch3_1f');
  const catalog = left.field.catalog;
  const old = catalog.create('smg');
  old.ammo = 3;
  old.reserve = 7;
  byId(left, 'gun_1').swap(old);
  const back = floor('ch3_1f');
  GroundMemory.fromJSON(JSON.parse(JSON.stringify(new GroundMemory().remember(left)))).restore(back);
  const weapon = byId(back, 'gun_1').weapon;
  assert.equal(weapon.id, 'smg');
  assert.equal(weapon.ammo, 3);
  assert.equal(weapon.reserve, 7);
});

test('GroundMemory deals a floor never left as it would, and keeps each floor apart', () => {
  const memory = new GroundMemory();
  const first = floor('ch3_1f');
  byId(first, 'gun_1').swap(null);
  memory.remember(first);
  const other = floor('ch3_2f');
  assert.equal(memory.restore(other), false);
  assert.equal(byId(other, 'gun_1').weapon.id, 'rifle', 'another floor is not touched');
  assert.equal(memory.has('ch3_1f'), true);
  assert.equal(memory.has('ch3_2f'), false);
});

test('GroundMemory lays down again what a dismissed teammate dropped, where it lay', () => {
  const left = floor('ch3_1f');
  const catalog = left.field.catalog;
  left.field.place(catalog.create('shotgun'), { x: 8, y: 0, z: 9 });
  const taken = left.field.place(catalog.create('katana'), { x: 1, y: 0, z: 1 });
  taken.swap(null);
  const back = floor('ch3_1f');
  new GroundMemory().remember(left).restore(back);
  const dropped = back.field.pickups.filter(pickup => pickup.id.startsWith(PickupField.DROPPED));
  assert.equal(dropped.length, 1, 'a dropped weapon someone took is gone for good');
  assert.equal(dropped[0].weapon.id, 'shotgun');
  assert.deepEqual(dropped[0].position, { x: 8, y: 0, z: 9 });
});

test('GroundMemory reads anything it did not write as an empty memory and skips items it cannot build', () => {
  for (const data of [null, 'x', { version: 99, levels: {} }, { version: 1 }]) {
    assert.equal(GroundMemory.fromJSON(data).levels.size, 0);
  }
  const memory = GroundMemory.fromJSON({ version: 1, levels: { ch3_1f: [
    { id: 'gun_1', item: 'laser', state: {} }, { id: 'med_1', item: 5 }, { id: 'nade_1', item: null },
  ] } });
  const back = floor('ch3_1f');
  memory.restore(back);
  assert.equal(byId(back, 'gun_1').weapon.id, 'rifle', 'an unknown item leaves what the field dealt');
  assert.equal(byId(back, 'med_1').weapon.id, 'bandage', 'a broken entry is dropped');
  assert.equal(byId(back, 'nade_1').empty, true);
});
