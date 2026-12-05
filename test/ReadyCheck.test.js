import test from 'node:test';
import assert from 'node:assert/strict';
import { ReadyCheck } from '../server/rooms/ReadyCheck.js';

test('the team is ready only when every member is', () => {
  const check = new ReadyCheck();
  const team = ['p1', 'p2'];
  assert.equal(check.complete(team), false);
  check.set('p1', true);
  assert.equal(check.isReady('p1'), true);
  assert.equal(check.complete(team), false, 'one of two is not enough');
  check.set('p2', true);
  assert.equal(check.complete(team), true);
  assert.equal(check.size, 2);
  assert.equal(check.complete(['p1', 'p2', 'p3']), false, 'a third member who has not said so holds the team');
});

test('ready can be taken back, and leaving forgets it', () => {
  const check = new ReadyCheck();
  check.set('p1', true);
  check.set('p1', true);
  assert.equal(check.size, 1, 'saying it twice is still once');
  check.set('p1', false);
  assert.equal(check.isReady('p1'), false);
  check.set('p2', true);
  check.remove('p2');
  check.remove('p9');
  assert.equal(check.size, 0);
});

test('an empty team is never ready, and clear starts a new round', () => {
  const check = new ReadyCheck();
  assert.equal(check.complete([]), false);
  check.set('p1', true);
  check.set('p2', true);
  check.clear();
  assert.equal(check.complete(['p1']), false);
  assert.equal(check.size, 0);
});
