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

test('a rename hand-off keeps a locked mouse only when the page can move', () => {
  assert.match(source, /const keptMouse = keepMouse && Boolean\(document\.pointerLockElement\) && this\.view\.canMove;/);
  assert.match(source, /if \(!keptMouse && document\.pointerLockElement\) document\.exitPointerLock\(\);\s+player\._releaseKeys\(\);/);
});

test('a kept lock marks the entry as entered after it is built', () => {
  const built = source.indexOf('new OnlineEntry(');
  const entered = source.search(/if \(keptMouse\) this\.entry\.enter\(\);/);
  assert.ok(built > 0 && entered > built);
});

test('only the rename hand-off asks to keep the mouse', () => {
  const host = readFileSync(new URL('../web/js/play/OnlineHost.js', import.meta.url), 'utf8');
  assert.match(host, /onRenamed: \(next, look\) => this\._play\(client, next, look, true\)/);
  assert.match(host, /onRegroup: next => this\._play\(client, next\),/);
});
