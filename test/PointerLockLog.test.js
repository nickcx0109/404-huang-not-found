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
