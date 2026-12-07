import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ShotTargets } from '../web/js/weapons/ShotTargets.js';
import { HitscanFire } from '../web/js/weapons/HitscanFire.js';
import { SpreadFire } from '../web/js/weapons/SpreadFire.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { FuelBarrelTargets } from '../web/js/game/fuel/FuelBarrelTargets.js';
import { BARREL_STATE } from '../web/js/game/fuel/FuelBarrel.js';

const LEVEL = { markers: [
  { id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 },
  { id: 'fuel_02', type: 'fuel', x: 0, z: 5, r: 0.8 },
] };

function setup({ wallAt = Infinity, enemies = [] } = {}) {
  const events = new EventBus();
  const field = FuelField.fromLevel(LEVEL, { required: 1, total: 2 });
  const targets = new ShotTargets();
  targets.add(new FuelBarrelTargets(field));
  const ctx = {
    events, players: [], enemies, time: 0, shotTargets: targets,
    collision: { raycast: () => wallAt },
    aim: { origin: { x: 0, y: 0.5, z: -5 }, direction: { x: 0, y: 0, z: 1 } },
  };
  return { ctx, field, targets };
}

test('ShotTargets picks the nearest hit of its providers and lets one be removed', () => {
  const targets = new ShotTargets();
  assert.equal(targets.nearest({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10), null);
  const far = { nearestShot: () => ({ distance: 7 }) };
  const near = { nearestShot: () => ({ distance: 3 }) };
  const removeFar = targets.add(far);
  targets.add(near);
  targets.add(near);
  assert.equal(targets.size, 2, 'a provider is held once');
  assert.equal(targets.nearest({}, {}, 10).distance, 3);
  removeFar();
  targets.remove(near);
  assert.equal(targets.size, 0);
  assert.throws(() => targets.add({}), TypeError);
});

test('a bullet blows up the nearest barrel it reaches, and stops there', () => {
  const { ctx, field } = setup();
  const hit = new HitscanFire().fire({ damage: 1, range: 30 }, ctx, 'p1');
  assert.equal(hit.targetId, 'fuel_01');
  assert.equal(hit.hitPart, 'object');
  assert.deepEqual(field.barrels.map(barrel => barrel.state), [BARREL_STATE.DESTROYED, BARREL_STATE.GROUND]);
});

test('a wall in front keeps the barrel behind it safe; short range does not reach', () => {
  const walled = setup({ wallAt: 3 });
  assert.equal(new HitscanFire().fire({ damage: 1, range: 30 }, walled.ctx, 'p1'), null);
  const short = setup();
  assert.equal(new HitscanFire().fire({ damage: 1, range: 4 }, short.ctx, 'p1'), null);
  assert.ok(short.field.barrels.every(barrel => barrel.onGround));
});

test('a zombie in front of the barrel takes the bullet instead', () => {
  const calls = [];
  const zombie = { id: 'enemy-1', position: { y: 0 }, headHeight: 1.7, damageable: { alive: true },
    hitVolume: { rayDistance: () => 2 } };
  const { ctx, field } = setup({ enemies: [zombie] });
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => calls.push(info.targetId));
  new HitscanFire().fire({ damage: 1, range: 30 }, ctx, 'p1');
  assert.deepEqual(calls, ['enemy-1']);
  assert.ok(field.barrels.every(barrel => barrel.onGround));
});

test('a barrel on a back is hit by a teammate but not by its carrier', () => {
  const { field, targets } = setup();
  field.barrels[0].liftBy('p1');
  field.barrels[0].follow({ x: 3, z: 3 });
  const aim = { origin: { x: 3, y: 1, z: -5 }, direction: { x: 0, y: 0, z: 1 } };
  assert.equal(targets.nearest(aim.origin, aim.direction, 30, 'p1'), null, 'own barrel');
  assert.equal(targets.nearest(aim.origin, aim.direction, 30, 'p2').targetId, 'fuel_01');
  const low = { x: 3, y: 0.2, z: -5 };
  assert.equal(targets.nearest(low, aim.direction, 30, 'p2'), null, 'under the barrel on the back');
});

test('shotgun pellets set each barrel off once', () => {
  const { ctx, field } = setup();
  const explosions = [];
  ctx.events.on(EVENTS.FUEL_DESTROYED, detail => explosions.push(detail.barrelId));
  const spread = new SpreadFire({ rng: () => 0 });
  spread.fire({ damage: 1, range: 30, pellets: 8, spread: 0 }, ctx, 'p1');
  assert.deepEqual(explosions, ['fuel_01', 'fuel_02'], 'eight pellets down the same line: one blast for each of the two barrels');
  assert.equal(field.usable, 0);
});

test('hazards lists the barrels that can still go off, with the game own hit test and blast radius', () => {
  const { field, targets } = setup();
  const [first, second] = targets.hazards();
  assert.deepEqual([first.id, first.x, first.z, first.blastRadius], ['fuel_01', 0, 0, field.rules.blastRadius]);
  assert.equal(second.id, 'fuel_02');
  const origin = { x: 0, y: 0.5, z: -5 };
  const along = { x: 0, y: 0, z: 1 };
  assert.equal(first.hit(origin, along, 20), first.targets.shotDistance(field.barrels[0], origin, along, 20));
  assert.equal(first.hit(origin, along, 20), 5 - field.rules.shotRadius, 'enters the box at its near face');
  assert.equal(first.hit(origin, { x: 0.3, y: 0, z: 1 }, 20), Infinity, 'a bullet 1.5 m wide of it misses');
  assert.equal(first.hit(origin, along, 3), Infinity, 'out of range');
  field.barrels[0].destroy();
  assert.deepEqual(targets.hazards().map(hazard => hazard.id), ['fuel_02'], 'a destroyed barrel is gone');
});

test('hazards follow a barrel on a back, and shotDistance skips the carrier own barrel', () => {
  const { field, targets } = setup();
  const barrel = field.barrels[0];
  barrel.liftBy('p1');
  barrel.follow({ x: 4, z: 2 });
  const hazard = targets.hazards().find(h => h.id === 'fuel_01');
  assert.deepEqual([hazard.x, hazard.z], [4, 2]);
  const origin = { x: 4, y: 1, z: -5 };
  const along = { x: 0, y: 0, z: 1 };
  assert.ok(Number.isFinite(hazard.hit(origin, along, 20, 'p2')), 'someone else hits it at back height');
  assert.equal(hazard.hit(origin, along, 20, 'p1'), Infinity, 'not its carrier');
  assert.equal(hazard.hit({ ...origin, y: 0.3 }, along, 20, 'p2'), Infinity, 'below the back box');
});

test('ShotTargets.hazards gathers from the providers that have them and shotDistance keeps nearestShot the same', () => {
  const { targets } = setup();
  targets.add({ nearestShot: () => null });
  assert.equal(targets.hazards().length, 2);
  const shot = targets.nearest({ x: 0, y: 0.5, z: -5 }, { x: 0, y: 0, z: 1 }, 20);
  assert.equal(shot.targetId, 'fuel_01');
  assert.equal(shot.distance, 5 - 0.35);
});
