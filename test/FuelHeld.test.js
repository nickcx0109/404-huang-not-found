import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { LoadoutHolder } from '../web/js/weapons/LoadoutHolder.js';
import { StarterPistol } from '../web/js/weapons/StarterPistol.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { FuelCan } from '../web/js/weapons/FuelCan.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';
import { BARREL_STATE } from '../web/js/game/fuel/FuelBarrel.js';
import { FuelMirror } from '../web/js/net/FuelMirror.js';
import { SnapshotWriter } from '../server/game/SnapshotWriter.js';

const LEVEL = { markers: [
  { id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 },
  { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
  { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
] };

function fixture() {
  const events = new EventBus();
  const ctx = { events, players: [], enemies: [], time: 0 };
  const add = (id, x, z) => {
    const holder = new LoadoutHolder(id, events);
    const player = new CombatPlayer(id, { x, z }, events, holder);
    player.position.x = x;
    player.position.z = z;
    holder.add(new StarterPistol());
    holder.add(new Bat());
    ctx.players.push(player);
    return player;
  };
  const moveTo = (player, x, z) => { player.controller.x = player.position.x = x; player.controller.z = player.position.z = z; };
  const dropped = [];
  events.on(EVENTS.FUEL_DROPPED, detail => dropped.push(detail));
  return { ctx, add, moveTo, dropped, field: FuelField.fromLevel(LEVEL, { depot: 'lift', required: 2, total: 2 }) };
}

test('FuelCan takes the carry slot and keeps the hands: no switching, no shooting, no second barrel', () => {
  const events = new EventBus();
  const holder = new LoadoutHolder('p1', events);
  holder.add(new StarterPistol());
  holder.add(new Bat());
  const can = new FuelCan('fuel_01');
  assert.deepEqual([can.id, can.slot, can.locksHands, can.usesAmmo, can.barrelId], ['fuel_barrel', 'carry', true, false, 'fuel_01']);
  assert.equal(new StarterPistol().locksHands, false);
  holder.equip(can);
  assert.equal(holder.current, can);
  assert.equal(holder.handsLocked, true);
  assert.equal(holder.switchTo(1), false, 'the pistol cannot be taken out');
  assert.equal(holder.cycle(1), false);
  assert.equal(holder.current, can);
  assert.equal(holder.canEquip(new Rifle()), false, 'nothing is picked up with full hands');
  assert.equal(holder.canEquip(new FuelCan('fuel_02')), false);
  assert.equal(can.fire({ time: 0, events }), false);
  assert.equal(holder.release('carry'), can);
  assert.equal(holder.handsLocked, false);
  assert.notEqual(holder.current, null, 'the hands go back to a weapon');
  assert.equal(holder.switchTo(2), true);
});

test('lifting puts the barrel in the hands; loading it into the lift frees them', () => {
  const { ctx, add, moveTo, field } = fixture();
  const p1 = add('p1', 0.5, 0);
  assert.equal(field.take(p1, ctx), true);
  assert.equal(p1.weapons.current.id, 'fuel_barrel');
  assert.equal(p1.weapons.current.barrelId, 'fuel_01');
  moveTo(p1, 0, -9.5);
  field.update(ctx);
  assert.equal(field.take(p1, ctx), true);
  assert.equal(field.delivered, 1);
  assert.equal(p1.weapons.inSlot('carry'), null);
  assert.equal(p1.weapons.handsLocked, false);
});

test('a carrier who goes down sets the barrel down where they fell; a teammate lifts it and delivers it', () => {
  const { ctx, add, moveTo, field, dropped } = fixture();
  const p1 = add('p1', 0.5, 0);
  const p2 = add('p2', 20, 20);
  field.take(p1, ctx);
  moveTo(p1, 3, -4);
  field.update(ctx);
  p1.downed = true;
  field.update(ctx);
  const barrel = field.barrels[0];
  assert.deepEqual([barrel.state, barrel.carrierId, barrel.position.x, barrel.position.z], [BARREL_STATE.GROUND, null, 3, -4]);
  assert.equal(barrel.displaced, true);
  assert.equal(p1.weapons.inSlot('carry'), null, 'the downed player no longer holds it');
  assert.deepEqual(dropped, [{ ownerId: 'p1', barrelId: 'fuel_01', x: 3, z: -4 }]);
  assert.equal(field.barrelOf('p1'), null);
  moveTo(p2, 3.5, -4);
  assert.equal(field.take(p2, ctx), true, 'anyone can lift it from there');
  assert.equal(field.barrelOf('p2'), barrel);
  assert.equal(p2.weapons.current.id, 'fuel_barrel');
  moveTo(p2, 0, -9.5);
  field.update(ctx);
  assert.equal(field.take(p2, ctx), true);
  assert.equal(field.delivered, 1);
});

test('a barrel that blows up in the hands frees them', () => {
  const { ctx, add, field } = fixture();
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, () => {});
  const p1 = add('p1', 0.5, 0);
  field.take(p1, ctx);
  field.shoot(field.barrels[0], 'p9', ctx);
  assert.equal(p1.weapons.inSlot('carry'), null);
});

test('a barrel carried in from another floor is back in the hands', () => {
  const { ctx, add, field } = fixture();
  const p1 = add('p1', 5, 5);
  field.restore(new FuelProgress({ delivered: [], destroyed: [], carried: { p1: 'fuel_09' }, required: 2, total: 2 }), ctx.players);
  assert.equal(p1.weapons.current.barrelId, 'fuel_09');
});

test('the snapshot says where a set-down barrel lies and the mirror puts it there', () => {
  const { ctx, add, moveTo, field } = fixture();
  const p1 = add('p1', 0.5, 0);
  const writer = new SnapshotWriter();
  const session = { objective: { field } };
  assert.deepEqual(writer.fuel(session)[0], { id: 'fuel_01', state: 'ground' }, 'a barrel where the level put it has no place');
  field.take(p1, ctx);
  moveTo(p1, 3, -4);
  p1.downed = true;
  field.update(ctx);
  const records = writer.fuel(session);
  assert.deepEqual(records[0], { id: 'fuel_01', state: 'ground', x: 3, z: -4 });
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.apply(records), ['fuel_01']);
  assert.deepEqual([mirror.barrels[0].position.x, mirror.barrels[0].position.z], [3, -4]);
  assert.deepEqual(mirror.apply(records), [], 'nothing changed');
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'ground' }]), ['fuel_01']);
  assert.deepEqual([mirror.barrels[0].position.x, mirror.barrels[0].position.z], [0, 0], 'back where the level put it');
});
