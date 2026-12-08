import test from 'node:test';
import assert from 'node:assert/strict';
import { FirstInputTrigger } from '../web/js/play/FirstInputTrigger.js';
import { ChapterStart, RunStart } from '../web/js/play/RunStarts.js';

function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)),
    removeEventListener: (type, fn) => listeners.get(type)?.delete(fn),
    send: (type, event = {}) => { for (const fn of [...(listeners.get(type) ?? [])]) fn(event); },
    count: type => listeners.get(type)?.size ?? 0,
  };
}

test('FirstInputTrigger fires on a key press or a mouse press', () => {
  const target = fakeTarget();
  let fired = 0;
  const trigger = new FirstInputTrigger(target, () => { fired++; });
  target.send('keydown', { key: 'w', code: 'KeyW' });
  assert.equal(fired, 1);
  target.send('mousedown', { button: 0 });
  assert.equal(fired, 2, 'asked again until the job is done, in case the browser refused');
  trigger.dispose();
  target.send('keydown', { key: 'w', code: 'KeyW' });
  assert.equal(fired, 2);
  assert.deepEqual([target.count('keydown'), target.count('mousedown')], [0, 0]);
});

test('FirstInputTrigger ignores Escape, modifiers, shortcuts and held-key repeats', () => {
  const target = fakeTarget();
  let fired = 0;
  new FirstInputTrigger(target, () => { fired++; });
  target.send('keydown', { key: 'Escape', code: 'Escape' });
  target.send('keydown', { key: 'Shift', code: 'ShiftLeft' });
  target.send('keydown', { key: 'r', code: 'KeyR', ctrlKey: true });
  target.send('keydown', { key: 'w', code: 'KeyW', repeat: true });
  target.send('keydown', { key: 'w', code: 'KeyW', isComposing: true });
  assert.equal(fired, 0);
  target.send('keydown', { key: ' ', code: 'Space' });
  assert.equal(fired, 1);
});

test('FirstInputTrigger lets go once the job is done', () => {
  const target = fakeTarget();
  let fired = 0;
  let done = false;
  const trigger = new FirstInputTrigger(target, () => { fired++; }, { done: () => done });
  target.send('keydown', { key: 'w', code: 'KeyW' });
  done = true;
  target.send('keydown', { key: 'w', code: 'KeyW' });
  assert.equal(fired, 1, 'not asked again once the mouse is locked');
  assert.equal(trigger.armed, false);
  assert.equal(target.count('keydown'), 0);
});

test('ChapterStart takes the mouse on the first key or click, not Escape', () => {
  const target = fakeTarget();
  const card = { name: 'title card' };
  const start = new ChapterStart(() => card, { target });
  assert.ok(start instanceof RunStart);
  assert.equal(start.lobbyScreen({}), card);
  assert.equal(start.continueScreen({}), card, 'what the player carries in does not bring back 「點一下繼續」');

  const app = { player: { locked: false, requests: 0, requestLock() { this.requests++; } }, game: { state: 'lobby' } };
  start.opened(app);
  target.send('keydown', { key: 'Escape', code: 'Escape' });
  assert.equal(app.player.requests, 0);
  target.send('keydown', { key: 'w', code: 'KeyW' });
  assert.equal(app.player.requests, 1);

  // The browser gave the mouse and the run started: nothing more is asked of it.
  app.player.locked = true;
  app.game.state = 'playing';
  target.send('mousedown', { button: 0 });
  assert.equal(app.player.requests, 1);
  assert.equal(target.count('keydown'), 0);
});

test('ChapterStart opened again lets go of the first trigger', () => {
  const target = fakeTarget();
  const start = new ChapterStart(null, { target });
  const app = { player: { locked: false, requestLock() {} }, game: { state: 'lobby' } };
  start.opened(app);
  start.opened(app);
  assert.equal(target.count('keydown'), 1);
});
