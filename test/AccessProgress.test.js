import test from 'node:test';
import assert from 'node:assert/strict';
import { AccessProgress } from '../web/js/game/access/AccessProgress.js';

test('NONE has no card and is frozen', () => {
  assert.equal(AccessProgress.NONE.keycard, false);
  assert.equal(AccessProgress.NONE.by, null);
  assert.ok(Object.isFrozen(AccessProgress.NONE));
});

test('withKeycard returns a new object and keeps the first taker', () => {
  const first = AccessProgress.NONE.withKeycard('p1');
  assert.notEqual(first, AccessProgress.NONE);
  assert.deepEqual([first.keycard, first.by], [true, 'p1']);
  assert.equal(first.withKeycard('p2').by, 'p1');
  assert.equal(AccessProgress.NONE.keycard, false);
});

test('toJSON and fromJSON round trip', () => {
  const json = AccessProgress.NONE.withKeycard('p1').toJSON();
  assert.deepEqual(json, { version: 1, keycard: true, by: 'p1' });
  assert.deepEqual(AccessProgress.fromJSON(json).toJSON(), json);
  assert.equal(AccessProgress.fromJSON(JSON.parse(JSON.stringify(AccessProgress.NONE))).keycard, false);
});

test('fromJSON returns null for anything it does not know', () => {
  for (const bad of [undefined, null, {}, { version: 2, keycard: true }, { version: 1, keycard: 'yes' }, { version: 1, keycard: true, by: 5 }]) {
    assert.equal(AccessProgress.fromJSON(bad), null);
  }
});

test('the constructor rejects bad values', () => {
  assert.throws(() => new AccessProgress({ keycard: 1 }), TypeError);
  assert.throws(() => new AccessProgress({ by: '' }), TypeError);
});
