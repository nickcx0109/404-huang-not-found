import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';
import { BARREL_STATE } from '../web/js/game/fuel/FuelBarrel.js';
import { FUEL_RULES } from '../web/js/game/fuel/FuelRules.js';
import { LevelData } from '../web/js/LevelData.js';
import { readFile } from 'node:fs/promises';

const LEVEL = { markers: [
  { id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 },
  { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
  { id: 'fuel_03', type: 'fuel', x: 20, z: 0, r: 0.8 },
  { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
  { id: 'ammo_1', type: 'ammo', x: 5, z: 5, r: 1 },
] };

/** A bullet hits that barrel: what FuelBarrelTargets does when a shot reaches it. */
function shoot(field, ctx, barrelId, shooterId = 'p9') {
  const barrel = field.barrels.find(candidate => candidate.id === barrelId);
  return field.shoot(barrel, shooterId, ctx);
}

function fixture(options = { depot: 'lift', required: 2, total: 3 }) {
  const events = new EventBus();
  const ctx = { events, players: [], enemies: [], time: 0 };
  const add = (id, x, z) => {
    const player = new CombatPlayer(id, { x, z }, events);
    player.position.x = x;
    player.position.z = z;
    ctx.players.push(player);
    return player;
  };
  const moveTo = (player, x, z) => { player.controller.x = player.position.x = x; player.controller.z = player.position.z = z; };
  const seen = [];
  for (const name of [EVENTS.FUEL_LIFTED, EVENTS.FUEL_DELIVERED, EVENTS.FUEL_DESTROYED, EVENTS.EXPLODED]) {
    events.on(name, detail => seen.push([name, detail]));
  }
  // Stands in for the session: area damage reaches every body it names.
  events.on(EVENTS.DAMAGE_REQUESTED, info => {
    [...ctx.players, ...ctx.enemies].find(body => body.id === info.targetId)?.damageable.takeDamage(info);
  });
  return { ctx, add, moveTo, seen, field: FuelField.fromLevel(LEVEL, options) };
}

test('FuelField reads barrels and the lift from the level', () => {
  const { field } = fixture();
  assert.deepEqual(field.barrels.map(barrel => barrel.id), ['fuel_01', 'fuel_02', 'fuel_03']);
  assert.equal(field.depot.id, 'lift');
  assert.deepEqual([field.delivered, field.required, field.usable, field.complete, field.failed], [0, 2, 3, false, false]);
  assert.equal(FuelField.fromLevel(LEVEL, { required: 2, total: 3 }).depot, null, 'a floor without a lift');
  assert.equal(FuelField.fromLevel({}).barrels.length, 0);
});

test('barrels from a level are lifted from FUEL_RULES.barrelReach, not the marker r; the lift keeps its r', () => {
  const { ctx, add, moveTo, field } = fixture();
  assert.equal(FUEL_RULES.barrelReach, 1.3);
  assert.deepEqual(field.barrels.map(barrel => barrel.radius), [1.3, 1.3, 1.3], 'the markers say r 0.8');
  assert.equal(field.depot.radius, 1.6);
  const player = add('p1', 1.64, 0);
  assert.equal(field.offerFor(player, {}).verb, 'prompt.fuel.lift', '1.29 m from the body edge (centre 1.64 m)');
  moveTo(player, 1.2, 0);
  assert.equal(field.offerFor(player, {}).verb, 'prompt.fuel.lift', 'the old reach missed this');
  moveTo(player, 1.7, 0);
  assert.equal(field.offerFor(player, {}), null, '1.35 m from the body edge is too far');
  moveTo(player, 1.6, 0);
  assert.equal(field.take(player, ctx), true);
  assert.equal(FuelField.fromLevel(LEVEL, { barrelReach: 2 }).barrels[0].radius, 2, 'a rules override still works');
});

test('the chapter 3 floors, loaded as the game loads them, use the reach from FuelRules', async () => {
  for (const name of ['ch3', 'ch3_2f']) {
    const raw = JSON.parse(await readFile(new URL('../web/levels/' + name + '.json', import.meta.url), 'utf8'));
    const level = new LevelData(raw, name);
    const field = FuelField.fromLevel(level, { depot: raw.objective.depot ?? null });
    // G101: every barrel is on the ground floor; the second floor only holds the key card and the elevator.
    assert.equal(field.barrels.length, name === 'ch3' ? raw.objective.total : 0, name + ' barrels');
    for (const barrel of field.barrels) assert.equal(barrel.radius, FUEL_RULES.barrelReach, name + ' ' + barrel.id);
    if (field.depot) assert.equal(field.depot.radius, 1.6, name + ' lift reach is unchanged');
  }
});

test('E lifts the nearest barrel, one at a time', () => {
  const { ctx, add, moveTo, field, seen } = fixture();
  const player = add('p1', 0.5, 0);
  assert.deepEqual(field.offerFor(player, {}), { name: '', swap: false, full: false, verb: 'prompt.fuel.lift', note: null });
  assert.equal(field.take(player, ctx), true);
  assert.equal(field.barrelOf('p1').id, 'fuel_01');
  assert.deepEqual(seen[0], [EVENTS.FUEL_LIFTED, { ownerId: 'p1', barrelId: 'fuel_01' }]);
  moveTo(player, 10.5, 0);
  assert.equal(field.offerFor(player, {}).note, 'prompt.fuel.oneAtATime', 'the second barrel is refused with a reason');
  assert.equal(field.take(player, ctx), false);
  assert.equal(field.barrels[1].state, BARREL_STATE.GROUND);
  moveTo(player, 50, 50);
  assert.equal(field.offerFor(player, {}), null, 'nothing to do away from barrels and the lift');
});

test('two players cannot lift the same barrel', () => {
  const { ctx, add, field } = fixture();
  const first = add('p1', 0.5, 0);
  const second = add('p2', -0.5, 0);
  assert.equal(field.take(first, ctx), true);
  assert.equal(field.take(second, ctx), false);
  assert.equal(field.offerFor(second, {}), null);
});

test('a carried barrel slows its carrier and rides along', () => {
  const { ctx, add, moveTo, field } = fixture();
  const player = add('p1', 0.5, 0);
  field.take(player, ctx);
  field.update(ctx);
  assert.equal(player.effects.multiplier('movementSpeed', ctx.time), field.rules.carrySpeed);
  moveTo(player, 3, 4);
  field.update(ctx);
  assert.deepEqual([field.barrels[0].position.x, field.barrels[0].position.z], [3, 4]);
  moveTo(player, 0, -9);
  field.take(player, ctx);
  ctx.time += 1;
  field.update(ctx);
  assert.equal(player.effects.multiplier('movementSpeed', ctx.time), 1, 'full speed again once the barrel is off the back');
});

test('E at the lift loads the barrel and counts it', () => {
  const { ctx, add, moveTo, field, seen } = fixture();
  const player = add('p1', 0.5, 0);
  assert.equal(field.offerFor({ ...player, position: { x: 0, z: -9 } }, {}), null, 'empty-handed at the lift: nothing');
  field.take(player, ctx);
  assert.equal(field.take(player, ctx), false, 'not at the lift: the barrel stays on the back');
  moveTo(player, 0, -9);
  assert.equal(field.offerFor(player, {}).verb, 'prompt.fuel.load');
  assert.equal(field.take(player, ctx), true);
  assert.deepEqual([field.delivered, field.barrelOf('p1'), field.barrels[0].state], [1, null, BARREL_STATE.DELIVERED]);
  assert.deepEqual(seen.at(-1), [EVENTS.FUEL_DELIVERED, { ownerId: 'p1', barrelId: 'fuel_01', delivered: 1, required: 2 }]);
});

test('once the lift is full no more barrels are lifted', () => {
  const { ctx, add, moveTo, field } = fixture();
  const player = add('p1', 0.5, 0);
  for (const x of [0.5, 10.5]) {
    moveTo(player, x, 0);
    field.take(player, ctx);
    moveTo(player, 0, -9);
    field.take(player, ctx);
  }
  assert.equal(field.complete, true);
  moveTo(player, 20.5, 0);
  assert.equal(field.offerFor(player, {}), null);
  assert.equal(field.take(player, ctx), false);
});

test('a bullet on the carrier\'s barrel blows it up: carrier hurt, barrel gone, others near hurt less', () => {
  const { ctx, add, field, seen } = fixture();
  const carrier = add('p1', 0.5, 0);
  const near = add('p2', 2.5, 0);
  const far = add('p3', 30, 0);
  field.take(carrier, ctx);
  field.update(ctx);
  assert.equal(shoot(field, ctx, 'fuel_01'), true);
  assert.equal(carrier.damageable.health, 100 - field.rules.blastDamage);
  assert.ok(near.damageable.health < 100 && near.damageable.health > carrier.damageable.health);
  assert.equal(far.damageable.health, 100);
  assert.deepEqual([field.barrelOf('p1'), field.barrels[0].state, field.usable], [null, BARREL_STATE.DESTROYED, 2]);
  assert.deepEqual(seen.filter(([name]) => name === EVENTS.FUEL_DESTROYED).map(([, detail]) => detail),
    [{ ownerId: 'p1', barrelId: 'fuel_01', usable: 2, required: 2 }]);
  const blast = seen.find(([name]) => name === EVENTS.EXPLODED)[1];
  assert.deepEqual([blast.kind, blast.x, blast.z, blast.radius, blast.ownerId], ['fuel', 0.5, 0, field.rules.blastRadius, 'p1']);
  assert.equal(shoot(field, ctx, 'fuel_01'), false, 'a destroyed barrel cannot blow up twice');
});

test('too many blown up barrels make the run fail', () => {
  const { ctx, add, moveTo, field } = fixture();
  const player = add('p1', 0.5, 0);
  player.damageable.maxHealth = player.damageable.health = 1000;
  for (const x of [0.5, 10.5]) {
    moveTo(player, x, 0);
    field.take(player, ctx);
    shoot(field, ctx, field.barrelOf('p1').id);
  }
  assert.deepEqual([field.usable, field.failed], [1, true]);
});

test('a carrier who leaves the game sets the barrel back where it stood', () => {
  const { ctx, add, field } = fixture();
  const player = add('p1', 0.5, 0);
  field.take(player, ctx);
  player.position.x = 7;
  field.update(ctx);
  ctx.players.length = 0;
  field.update(ctx);
  assert.deepEqual([field.barrels[0].state, field.barrels[0].position.x], [BARREL_STATE.GROUND, 0]);
});

test('setDown puts the carried barrel on the ground at the spot and says so', () => {
  const { ctx, add, field } = fixture();
  const dropped = [];
  ctx.events.on(EVENTS.FUEL_DROPPED, detail => dropped.push(detail));
  const player = add('p1', 0.5, 0);
  assert.equal(field.setDown(player, { x: 3, z: 4 }, ctx), false, 'nothing on the back');
  field.take(player, ctx);
  assert.equal(field.setDown(player, { x: 3, z: 4 }, ctx), true);
  const barrel = field.barrels[0];
  assert.deepEqual([barrel.state, barrel.carrierId, barrel.position.x, barrel.position.z], [BARREL_STATE.GROUND, null, 3, 4]);
  assert.deepEqual(dropped, [{ ownerId: 'p1', barrelId: 'fuel_01', x: 3, z: 4 }]);
  assert.equal(field.barrelOf('p1'), null);
});

test('capture and restore carry the run to another floor', () => {
  const { ctx, add, moveTo, field } = fixture();
  const player = add('p1', 0.5, 0);
  field.take(player, ctx);
  moveTo(player, 0, -9);
  field.take(player, ctx);                 // fuel_01 delivered
  moveTo(player, 10.5, 0);
  field.take(player, ctx);
  shoot(field, ctx, 'fuel_02');            // fuel_02 destroyed
  moveTo(player, 20.5, 0);
  field.take(player, ctx);                 // fuel_03 on the back
  const progress = FuelProgress.fromJSON(JSON.parse(JSON.stringify(field.capture())));
  assert.deepEqual([progress.delivered, progress.destroyed, progress.carried], [['fuel_01'], ['fuel_02'], { p1: 'fuel_03' }]);

  // The same floor again (a new session): everything is as it was left.
  const again = fixture();
  const back = again.add('p1', 3, 3);
  again.field.restore(progress, again.ctx.players);
  assert.deepEqual(again.field.barrels.map(barrel => barrel.state),
    [BARREL_STATE.DELIVERED, BARREL_STATE.DESTROYED, BARREL_STATE.CARRIED]);
  assert.deepEqual([again.field.delivered, again.field.usable, again.field.barrelOf('p1').id], [1, 2, 'fuel_03']);
  assert.deepEqual([again.field.barrels[2].position.x, again.field.barrels[2].position.z], [3, 3]);
  assert.ok(back);

  // Another floor, which has no fuel_03: it arrives as a visitor on the player's back.
  const upstairs = new FuelField({ rules: { required: 2, total: 3 } });
  upstairs.restore(progress, [{ id: 'p1', position: { x: 1, z: 2 } }]);
  assert.deepEqual([upstairs.delivered, upstairs.barrels.length, upstairs.barrelOf('p1').visiting], [1, 1, true]);
  upstairs.update({ players: [], time: 0 });
  assert.equal(upstairs.barrels.length, 0, 'a visitor leaves with its carrier');
  assert.deepEqual(upstairs.capture().carried, {});
});

test('a barrel on the ground blows up too, credited to the shooter; the carrier is not hurt by a zombie hit', () => {
  const { ctx, add, field, seen } = fixture();
  const carrier = add('p1', 0.5, 0);
  const near = add('p2', 10.5, 0);
  field.take(carrier, ctx);
  carrier.damageable.takeDamage(new DamageInfo({ amount: 5, sourceId: 'enemy-1', targetId: 'p1', kind: 'melee' }));
  assert.equal(field.barrelOf('p1').id, 'fuel_01', 'a zombie hitting the carrier sets nothing off');
  assert.equal(shoot(field, ctx, 'fuel_02', 'p1'), true);
  assert.equal(field.barrels[1].state, BARREL_STATE.DESTROYED);
  assert.ok(near.damageable.health < 100, 'the blast hurts whoever stands near it');
  assert.equal(seen.find(([name]) => name === EVENTS.FUEL_DESTROYED)[1].ownerId, 'p1');
});
