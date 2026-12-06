import test from 'node:test';
import assert from 'node:assert/strict';
import { AccessMirror } from '../web/js/net/AccessMirror.js';

test('a new mirror has neither the card nor an open elevator', () => {
  assert.deepEqual({ ...new AccessMirror().accessStatus }, { keycard: false, open: false });
});

test('a valid record is copied and reports a change once', () => {
  const mirror = new AccessMirror();
  assert.equal(mirror.apply({ keycard: true, open: true }), true);
  assert.deepEqual({ ...mirror.accessStatus }, { keycard: true, open: true });
  assert.equal(mirror.apply({ keycard: true, open: true }), false);
});

test('anything else is ignored', () => {
  const mirror = new AccessMirror();
  mirror.apply({ keycard: true, open: false });
  for (const bad of [undefined, null, 'x', {}, { keycard: 1, open: true }, { keycard: true }]) {
    assert.equal(mirror.apply(bad), false);
  }
  assert.deepEqual({ ...mirror.accessStatus }, { keycard: true, open: false });
});
