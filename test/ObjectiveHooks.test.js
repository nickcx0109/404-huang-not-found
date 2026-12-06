import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { EndlessObjective } from '../web/js/game/objectives/EndlessObjective.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { PickupInteraction } from '../web/js/pickups/PickupInteraction.js';

const ARENA = {
  name: 'hooks-test', bounds: { w: 20, d: 20 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 5, z: 5, r: 0 }] },
};

test('the Objective base has no tally, no interactions and nothing to carry', () => {
  const plain = new EndlessObjective();
  assert.equal(plain.tally, null);
  assert.deepEqual(plain.interactions, []);
  assert.equal(plain.carryState(), null);
  assert.equal(plain.takeDeparture(), null);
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

test('GameSession.lose ends a run that is going, and only then', t => {
  const session = createSession(ARENA, { players: [{ id: 'p1', controller: { x: 0, z: 0 } }] });
  session.start();
  session.update(1 / 30);
  t.after(() => session.dispose());
  assert.equal(session.lose(), true);
  assert.equal(session.state, 'game-over');
  assert.equal(session.win(), false);
});

test('Objectives hands the level to the kind it builds', () => {
  const seen = [];
  const objectives = new Objectives().register('probe', (data, level) => { seen.push(data, level); return new EndlessObjective(); });
  const level = { markers: [] };
  objectives.create({ type: 'probe' }, level);
  objectives.create({ type: 'probe' });
  assert.deepEqual(seen, [{ type: 'probe' }, level, { type: 'probe' }, null]);
});
