import test from 'node:test';
import assert from 'node:assert/strict';
import { FuelBarrel, BARREL_STATE } from '../web/js/game/fuel/FuelBarrel.js';
import { FuelDepot } from '../web/js/game/fuel/FuelDepot.js';
import { FUEL_RULES, fuelRules } from '../web/js/game/fuel/FuelRules.js';

const playerAt = (x, z) => ({ id: 'p1', position: { x, y: 0, z }, body: { radius: 0.3 } });

test('a fuel barrel can be lifted only from the ground and within reach', () => {
  const barrel = new FuelBarrel('fuel_01', { x: 0, z: 0 }, { radius: 0.8 });
  assert.equal(barrel.state, BARREL_STATE.GROUND);
  assert.equal(barrel.reachableBy(playerAt(1.0, 0)), true, 'edge of the body is 0.7 m away');
  assert.equal(barrel.reachableBy(playerAt(1.2, 0)), false);
  assert.equal(barrel.liftBy('p1'), true);
  assert.equal(barrel.carried, true);
  assert.equal(barrel.carrierId, 'p1');
  assert.equal(barrel.liftBy('p2'), false, 'a carried barrel cannot be taken');
  assert.equal(barrel.reachableBy(playerAt(0, 0)), false);
});

test('a fuel barrel is lifted from FUEL_RULES.barrelReach (1.3 m from the body edge) by default', () => {
  assert.equal(FUEL_RULES.barrelReach, 1.3);
  const barrel = new FuelBarrel('fuel_01', { x: 0, z: 0 });
  assert.equal(barrel.radius, FUEL_RULES.barrelReach);
  assert.equal(barrel.reachableBy(playerAt(1.55, 0)), true, 'edge of the body is 1.25 m away');
  assert.equal(barrel.reachableBy(playerAt(1.7, 0)), false);
});

test('a carried barrel follows its carrier and goes back home when set back', () => {
  const barrel = new FuelBarrel('fuel_01', { x: 2, z: 3 });
  barrel.liftBy('p1');
  barrel.follow({ x: 9, z: -4 });
  assert.deepEqual([barrel.position.x, barrel.position.z], [9, -4]);
  assert.equal(barrel.returnHome(), true);
  assert.deepEqual([barrel.position.x, barrel.position.z, barrel.state, barrel.carrierId], [2, 3, BARREL_STATE.GROUND, null]);
  assert.equal(barrel.returnHome(), false, 'only a carried barrel is set back');
});

test('a delivered or destroyed barrel is spent for good', () => {
  const delivered = new FuelBarrel('a', { x: 0, z: 0 });
  delivered.liftBy('p1');
  assert.equal(delivered.deliver(), true);
  assert.deepEqual([delivered.state, delivered.carrierId, delivered.spent], [BARREL_STATE.DELIVERED, null, true]);
  assert.equal(delivered.destroy(), false);
  assert.equal(delivered.liftBy('p1'), false);
  const destroyed = new FuelBarrel('b', { x: 0, z: 0 });
  assert.equal(destroyed.destroy(), true);
  assert.equal(destroyed.deliver(), false);
  assert.equal(destroyed.state, BARREL_STATE.DESTROYED);
});

test('a fuel barrel rejects a negative reach and remembers whether it is a visitor', () => {
  assert.throws(() => new FuelBarrel('a', { x: 0, z: 0 }, { radius: -1 }), RangeError);
  assert.equal(new FuelBarrel('a', { x: 0, z: 0 }).visiting, false);
  assert.equal(new FuelBarrel('a', { x: 0, z: 0 }, { visiting: true }).visiting, true);
});

test('the fuel depot is reached from the edge of the body', () => {
  const depot = new FuelDepot('lift', { x: 0, z: 0 }, { radius: 1.6 });
  assert.equal(depot.reachableBy(playerAt(1.8, 0)), true);
  assert.equal(depot.reachableBy(playerAt(2.0, 0)), false);
  assert.throws(() => new FuelDepot('lift', { x: 0, z: 0 }, { radius: -1 }), RangeError);
});

test('fuel rules follow the story and take overrides', () => {
  assert.equal(FUEL_RULES.required, 10);
  assert.equal(FUEL_RULES.total, 20);
  assert.ok(FUEL_RULES.carrySpeed < 1);
  const rules = fuelRules({ required: 3, total: 5, unknown: 7 });
  assert.deepEqual([rules.required, rules.total, rules.unknown], [3, 5, undefined]);
  assert.equal(rules.blastDamage, FUEL_RULES.blastDamage);
  assert.throws(() => fuelRules({ required: 0 }), RangeError);
  assert.throws(() => fuelRules({ required: 5, total: 4 }), RangeError);
  assert.throws(() => fuelRules({ carrySpeed: 0 }), RangeError);
  assert.throws(() => fuelRules({ carrySpeed: 1.2 }), RangeError);
  assert.throws(() => fuelRules({ blastDamage: -1 }), RangeError);
});
