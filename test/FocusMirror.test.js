import test from 'node:test';
import assert from 'node:assert/strict';
import { FocusMirror } from '../web/js/net/FocusMirror.js';

test('a focus mirror starts with no focus and reports only real changes', () => {
  const mirror = new FocusMirror();
  assert.equal(mirror.focus, null);
  assert.equal(mirror.apply('a'), true);
  assert.equal(mirror.focus, 'a');
  assert.equal(mirror.apply('a'), false);
  assert.equal(mirror.apply(null), true);
  assert.equal(mirror.focus, null);
});

test('a focus mirror ignores what is not a string or null (an older server sends nothing)', () => {
  const mirror = new FocusMirror();
  mirror.apply('a');
  for (const value of [undefined, 5, {}]) {
    assert.equal(mirror.apply(value), false);
    assert.equal(mirror.focus, 'a');
  }
});
