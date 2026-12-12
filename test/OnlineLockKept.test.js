import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../web/js/play/OnlineMode.js', import.meta.url), 'utf8');

// OnlineMode needs the DOM and three.js, so its lock handling is checked at the source, like NeverPausePolicy.
test('a reconnecting connection keeps the mouse; only a lost one frees it', () => {
  const body = source.slice(source.indexOf('  _connection(state) {'), source.indexOf('  /** Sends the current pose'));
  assert.match(body, /connection === 'lost' && document\.pointerLockElement\) document\.exitPointerLock\(\)/);
  assert.doesNotMatch(body, /connection !== 'open'/);
});

test('no pose is sent while the connection is not open', () => {
  assert.match(source, /view\.canMove && view\.connection === 'open'\) this\._sendPose/);
});
