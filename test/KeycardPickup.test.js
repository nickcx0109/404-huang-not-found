import test from 'node:test';
import assert from 'node:assert/strict';
import { KeycardPickup, KEYCARD_REACH } from '../web/js/game/access/KeycardPickup.js';

const at = (x, z, extra = {}) => ({ id: 'p1', position: { x, z }, body: { radius: 0.35 }, damageable: { alive: true }, downed: false, ...extra });

function card({ taken = false, canTake = true } = {}) {
  const state = { taken, canTake, took: [] };
  const pickup = new KeycardPickup('k', { x: 0, z: 0 }, {
    taken: () => state.taken, canTake: () => state.canTake, onTake: (player, ctx) => state.took.push([player, ctx]),
  });
  return { pickup, state };
}

test('out of reach there is no offer and nothing to take', () => {
  const { pickup, state } = card();
  const far = at(5, 0);
  assert.equal(pickup.offerFor(far, {}), null);
  assert.equal(pickup.take(far, {}), false);
  assert.equal(state.took.length, 0);
  assert.equal(KEYCARD_REACH, 1.3);
});

test('before the fuel is done the offer is a note and E does nothing', () => {
  const { pickup, state } = card({ canTake: false });
  const near = at(1, 0);
  const offer = pickup.offerFor(near, {});
  assert.equal(offer.note, 'prompt.keycard.fuelFirst');
  assert.equal(offer.verb, null);
  assert.equal(pickup.take(near, {}), false);
  assert.equal(state.took.length, 0);
});

test('when allowed the offer is a verb and E takes it once', () => {
  const { pickup, state } = card();
  const near = at(1, 0);
  const ctx = {};
  assert.equal(pickup.offerFor(near, {}).verb, 'prompt.keycard.take');
  assert.equal(pickup.take(near, ctx), true);
  assert.deepEqual(state.took, [[near, ctx]]);
});

test('a card that is gone offers nothing', () => {
  const { pickup } = card({ taken: true });
  assert.equal(pickup.offerFor(at(1, 0), {}), null);
  assert.equal(pickup.take(at(1, 0), {}), false);
});

test('a dead or downed player cannot take it', () => {
  const { pickup, state } = card();
  assert.equal(pickup.take(at(1, 0, { damageable: { alive: false } }), {}), false);
  assert.equal(pickup.take(at(1, 0, { downed: true }), {}), false);
  assert.equal(state.took.length, 0);
});
