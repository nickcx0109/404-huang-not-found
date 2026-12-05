import test from 'node:test';
import assert from 'node:assert/strict';
import { EndlessObjective } from '../web/js/game/objectives/EndlessObjective.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { PickupInteraction } from '../web/js/pickups/PickupInteraction.js';

test('the Objective base has no tally, no interactions and nothing to carry', () => {
  const plain = new EndlessObjective();
  assert.equal(plain.tally, null);
  assert.deepEqual(plain.interactions, []);
  assert.equal(plain.carryState(), null);
  assert.equal(plain.begin({}), undefined);
  assert.equal(plain.restoreCarry({}, {}), undefined);
  assert.equal(plain.dispose(), undefined);
});

test('PickupInteraction asks its extra parts before guns and ammo', () => {
  const calls = [];
  const part = name => ({ take: () => { calls.push(name); return name === 'fuel'; }, offerFor: () => null });
  const list = new PickupInteraction({ weaponPickups: part('guns'), ammoCrates: part('ammo'), extras: [part('fuel')] });
  assert.equal(list.take({}, {}), true);
  assert.deepEqual(calls, ['fuel']);
  assert.equal(new PickupInteraction({ weaponPickups: part('guns'), ammoCrates: part('ammo') }).parts.length, 2);
});

test('Objectives hands the level to the kind it builds', () => {
  const seen = [];
  const objectives = new Objectives().register('probe', (data, level) => { seen.push(data, level); return new EndlessObjective(); });
  const level = { markers: [] };
  objectives.create({ type: 'probe' }, level);
  objectives.create({ type: 'probe' });
  assert.deepEqual(seen, [{ type: 'probe' }, level, { type: 'probe' }, null]);
});
