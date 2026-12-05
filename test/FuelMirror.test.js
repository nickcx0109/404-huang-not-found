import test from 'node:test';
import assert from 'node:assert/strict';
import { FuelMirror } from '../web/js/net/FuelMirror.js';

const LEVEL = {
  name: 'mirror-test', bounds: { w: 40, d: 40 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 15, z: 15, r: 0 }] },
  objective: { type: 'fuel', required: 1, total: 2, depot: 'lift' },
  markers: [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
  ],
};

test('FuelMirror starts with every barrel of the level on the ground', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.barrels.map(barrel => [barrel.id, barrel.state, barrel.home.x]), [['fuel_01', 'ground', 5], ['fuel_02', 'ground', 10]]);
  assert.equal(FuelMirror.fromLevel({}).barrels.length, 0);
});

test('FuelMirror follows the server list and reports what changed', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.apply(undefined), [], 'a snapshot without the list changes nothing');
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'carried', by: 'p2' }, { id: 'fuel_02', state: 'ground' }]), ['fuel_01']);
  assert.deepEqual([mirror.barrels[0].carried, mirror.barrels[0].carrierId], [true, 'p2']);
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'carried', by: 'p2' }]), [], 'the same again');
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'delivered' }, { id: 'fuel_02', state: 'flying' }, null]), ['fuel_01']);
  assert.deepEqual([mirror.barrels[0].spent, mirror.barrels[0].carrierId, mirror.barrels[1].state], [true, null, 'ground']);
});

test('FuelMirror takes in a barrel from another floor and lets it go again', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.apply([{ id: 'fuel_15', state: 'carried', by: 'p1' }]), ['fuel_15']);
  assert.deepEqual([mirror.barrels.length, mirror.barrels[2].visiting, mirror.barrels[2].carrierId], [3, true, 'p1']);
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'ground' }]), ['fuel_15']);
  assert.equal(mirror.barrels.length, 2);
});
