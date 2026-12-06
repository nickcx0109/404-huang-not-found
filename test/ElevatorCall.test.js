import test from 'node:test';
import assert from 'node:assert/strict';
import { ElevatorCall } from '../web/js/game/access/ElevatorCall.js';
import { ElevatorLock } from '../web/js/game/access/ElevatorLock.js';
import { InteractionList } from '../web/js/pickups/InteractionList.js';

const at = (x, z, extra = {}) => ({ id: 'p1', position: { x, z }, body: { radius: 0.35 }, damageable: { alive: true }, downed: false, ...extra });

function lift() {
  const state = { fuel: false, card: false, rode: [] };
  const lock = new ElevatorLock([
    { met: () => state.fuel, note: 'prompt.elevator.needFuel' },
    { met: () => state.card, note: 'prompt.elevator.needKeycard' },
  ]);
  const call = new ElevatorCall('e', { x: 0, z: 0 }, { radius: 1, lock, onRide: (player, ctx) => state.rode.push([player, ctx]) });
  return { call, state };
}

test('the note follows what the lock is missing, then the verb appears', () => {
  const { call, state } = lift();
  const near = at(0.5, 0);
  assert.equal(call.offerFor(near, {}).note, 'prompt.elevator.needFuel');
  state.fuel = true;
  assert.equal(call.offerFor(near, {}).note, 'prompt.elevator.needKeycard');
  state.card = true;
  const offer = call.offerFor(near, {});
  assert.equal(offer.verb, 'prompt.elevator.ride');
  assert.equal(offer.note, null);
  assert.equal(call.offerFor(at(9, 0), {}), null);
});

test('a locked elevator lets the next part act', () => {
  const { call, state } = lift();
  let other = 0;
  const list = new InteractionList([call, { take: () => { other++; return true; }, offerFor: () => null }]);
  assert.equal(call.take(at(0.5, 0), {}), false);
  assert.equal(list.take(at(0.5, 0), {}), true);
  assert.equal(other, 1);
  assert.equal(state.rode.length, 0);
});

test('an open elevator rides, except for a downed player', () => {
  const { call, state } = lift();
  state.fuel = state.card = true;
  assert.equal(call.take(at(0.5, 0, { downed: true }), {}), false);
  const player = at(0.5, 0);
  const ctx = {};
  assert.equal(call.take(player, ctx), true);
  assert.deepEqual(state.rode, [[player, ctx]]);
});
