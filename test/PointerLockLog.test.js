import assert from 'node:assert/strict';
import test from 'node:test';
import { PointerLockLog } from '../web/js/player/PointerLockLog.js';

function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) ?? []), fn]); },
    removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) ?? []).filter(f => f !== fn)); },
    fire(type) { for (const fn of listeners.get(type) ?? []) fn({ type }); },
    count(type) { return (listeners.get(type) ?? []).length; },
  };
}

test('records lock changes with the game state at that moment', () => {
  const doc = Object.assign(fakeTarget(), { pointerLockElement: {}, hidden: false, hasFocus: () => true });
  const win = fakeTarget();
  let state = { mode: 'playing', downed: false };
  const lines = [];
  const log = new PointerLockLog(doc, win, () => state, { now: () => 12.4, print: line => lines.push(line) });

  doc.fire('pointerlockchange');
  state = { mode: 'playing', downed: true };
  doc.pointerLockElement = null;
  doc.fire('pointerlockchange');
  win.fire('blur');

  assert.deepEqual(log.entries.map(e => [e.type, e.locked, e.downed]), [
    ['pointerlockchange', true, false], ['pointerlockchange', false, true], ['blur', false, true],
  ]);
  assert.equal(log.entries[0].time, 12);
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^\[pointerlock\] .*"downed":true/);
});

test('keeps only the latest entries and survives a failing snapshot', () => {
  const doc = Object.assign(fakeTarget(), { pointerLockElement: null, hidden: true });
  const log = new PointerLockLog(doc, fakeTarget(), () => { throw new Error('boom'); }, { max: 2, print: () => {} });
  doc.fire('pointerlockerror');
  doc.fire('visibilitychange');
  doc.fire('pointerlockerror');
  assert.equal(log.entries.length, 2);
  assert.equal(log.entries[0].type, 'visibilitychange');
  assert.equal(log.entries[1].snapshotError, 'boom');
  assert.equal(log.entries[1].focused, null);
});

test('dispose removes the listeners', () => {
  const doc = Object.assign(fakeTarget(), { pointerLockElement: null });
  const win = fakeTarget();
  const log = new PointerLockLog(doc, win, () => ({}), { print: () => {} });
  assert.equal(doc.count('pointerlockchange'), 1);
  log.dispose();
  assert.equal(doc.count('pointerlockchange'), 0);
  assert.equal(win.count('blur'), 0);
});

test('a lost lock notes the keys and mouse buttons seen just before it', () => {
  const doc = Object.assign(fakeTarget(), { pointerLockElement: {}, hidden: false, hasFocus: () => true });
  const win = fakeTarget();
  let time = 1000;
  const log = new PointerLockLog(doc, win, () => ({}), { now: () => time, print: () => {} });
  time = 1100;
  for (const [, type, handler] of log.handlers) if (type === 'keydown') handler({ code: 'Escape' });
  for (const [, type, handler] of log.handlers) if (type === 'mousedown') handler({ buttons: 1 });
  time = 1250;
  doc.pointerLockElement = null;
  doc.fire('pointerlockchange');
  assert.deepEqual(log.entries[0].recentKeys, ['Escape']);
  assert.equal(log.entries[0].recentButtons, 1);

  time = 5000;
  doc.fire('pointerlockchange');
  assert.deepEqual(log.entries[1].recentKeys, [], 'old input is not blamed: the browser let go by itself');
  assert.equal(log.entries[1].recentButtons, null);

  doc.pointerLockElement = {};
  doc.fire('pointerlockchange');
  assert.equal('recentKeys' in log.entries[2], false, 'a gained lock carries no input note');
  log.dispose();
  assert.equal(win.count('keydown'), 0);
  assert.equal(doc.count('mousedown'), 0);
});

test('with traceExit every exitPointerLock call is logged with its caller and still reaches the browser', () => {
  let exits = 0;
  const original = function () { exits++; };
  const doc = Object.assign(fakeTarget(), { pointerLockElement: {}, hidden: false, hasFocus: () => true, exitPointerLock: original });
  const win = fakeTarget();
  const log = new PointerLockLog(doc, win, () => ({ connection: 'reconnecting' }), { traceExit: true, now: () => 1, print: () => {} });
  function releaseFromTheNetwork() { doc.exitPointerLock(); }
  releaseFromTheNetwork();
  assert.equal(exits, 1);
  assert.equal(log.entries[0].type, 'exitPointerLock');
  assert.equal(log.entries[0].connection, 'reconnecting');
  assert.ok(log.entries[0].caller.some(line => line.includes('releaseFromTheNetwork')), 'the caller is named');
  log.note('netstate', { netEvent: 'open' });
  assert.deepEqual([log.entries[1].type, log.entries[1].netEvent], ['netstate', 'open']);
  log.dispose();
  assert.equal(doc.exitPointerLock, original, 'the original is restored');
});

test('without traceExit the document is left alone', () => {
  const original = () => {};
  const doc = Object.assign(fakeTarget(), { pointerLockElement: null, exitPointerLock: original });
  new PointerLockLog(doc, fakeTarget(), () => ({}), { print: () => {} });
  assert.equal(doc.exitPointerLock, original);
});
