import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineEntry } from '../web/js/play/OnlineEntry.js';

function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)),
    removeEventListener: (type, fn) => listeners.get(type)?.delete(fn),
    send: (type, event = {}) => { for (const fn of [...(listeners.get(type) ?? [])]) fn(event); },
    count: type => listeners.get(type)?.size ?? 0,
  };
}

function setup(canEnter = false) {
  const target = fakeTarget();
  const state = { canEnter, locks: 0 };
  const entry = new OnlineEntry(target, { canEnter: () => state.canEnter, lock: () => { state.locks++; } });
  return { target, state, entry };
}

test('nothing takes the mouse while the game is not in play (room, hero select, results)', () => {
  const { target, state, entry } = setup(false);
  target.send('keydown', { key: 'w', code: 'KeyW' });
  target.send('mousedown', { button: 0 });
  assert.equal(state.locks, 0);
  assert.equal(entry.entered, false);
});

test('the first key once in play takes the mouse; Esc, Shift, Ctrl+R and repeats do not', () => {
  const { target, state } = setup(true);
  target.send('keydown', { key: 'Escape', code: 'Escape' });
  target.send('keydown', { key: 'Shift', code: 'ShiftLeft' });
  target.send('keydown', { key: 'r', code: 'KeyR', ctrlKey: true });
  target.send('keydown', { key: 'w', code: 'KeyW', repeat: true });
  assert.equal(state.locks, 0);
  target.send('keydown', { key: 'w', code: 'KeyW' });
  assert.equal(state.locks, 1);
});

test('a key before play does nothing, the same key once in play does', () => {
  const { target, state } = setup(false);
  target.send('keydown', { key: 'w', code: 'KeyW' });
  state.canEnter = true;
  target.send('mousedown', { button: 0 });
  assert.equal(state.locks, 1);
});

test('a refused lock is asked for again on the next click', () => {
  const { target, state, entry } = setup(true);
  target.send('mousedown', { button: 0 });
  assert.equal(entry.entered, false);
  target.send('mousedown', { button: 0 });
  assert.equal(state.locks, 2);
});

test('once the mouse is locked it lets go: no listeners, no more locks', () => {
  const { target, state, entry } = setup(true);
  target.send('mousedown', { button: 0 });
  entry.enter();
  assert.equal(entry.entered, true);
  assert.equal(target.count('keydown'), 0);
  assert.equal(target.count('mousedown'), 0);
  target.send('mousedown', { button: 0 });
  assert.equal(state.locks, 1);
});

test('enter and dispose can be called again without error', () => {
  const { entry } = setup(true);
  entry.enter();
  entry.enter();
  entry.dispose();
  entry.dispose();
  assert.equal(entry.entered, true);
});
