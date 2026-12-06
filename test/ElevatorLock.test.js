import test from 'node:test';
import assert from 'node:assert/strict';
import { ElevatorLock } from '../web/js/game/access/ElevatorLock.js';

test('the lock is open only when every requirement is met, and names the first unmet one', () => {
  let fuel = false;
  let card = false;
  const lock = new ElevatorLock([{ met: () => fuel, note: 'needFuel' }, { met: () => card, note: 'needCard' }]);
  assert.equal(lock.open, false);
  assert.equal(lock.missing, 'needFuel');
  card = true;
  assert.equal(lock.missing, 'needFuel', 'list order wins, not what is met');
  card = false;
  fuel = true;
  assert.equal(lock.missing, 'needCard', 'requirements are read live');
  card = true;
  assert.equal(lock.open, true);
  assert.equal(lock.missing, null);
});

test('an empty lock is open', () => {
  assert.equal(new ElevatorLock([]).open, true);
});

test('bad requirements throw', () => {
  assert.throws(() => new ElevatorLock(null), TypeError);
  assert.throws(() => new ElevatorLock([{ met: () => true }]), TypeError);
  assert.throws(() => new ElevatorLock([{ note: 'x' }]), TypeError);
});
