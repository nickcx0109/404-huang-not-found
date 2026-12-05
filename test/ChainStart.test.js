import test from 'node:test';
import assert from 'node:assert/strict';
import { FirstInputTrigger } from '../web/js/play/FirstInputTrigger.js';
import { ChainStart, ChapterStart, RunStart } from '../web/js/play/RunStarts.js';
import { ChapterTitleCard } from '../web/js/ui/hud/ChapterTitleCard.js';
import { I18n } from '../web/js/i18n/I18n.js';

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

test('ChainStart is a chapter start that takes the mouse on the first key or click, not Escape', () => {
  const target = fakeTarget();
  const card = { name: 'title card' };
  const start = new ChainStart(() => card, { target });
  assert.ok(start instanceof ChapterStart && start instanceof RunStart);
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

test('ChainStart opened again lets go of the first trigger', () => {
  const target = fakeTarget();
  const start = new ChainStart(null, { target });
  const app = { player: { locked: false, requestLock() {} }, game: { state: 'lobby' } };
  start.opened(app);
  start.opened(app);
  assert.equal(target.count('keydown'), 1);
});

test('ChapterTitleCard shows the chapter name only while the run waits to start and never blocks a click', () => {
  const i18n = new I18n();
  const chapter = { id: 'ch2', number: 2 };
  assert.equal(ChapterTitleCard.describe({ state: 'playing' }, chapter, i18n), null);
  const words = ChapterTitleCard.describe({ state: 'lobby' }, chapter, i18n);
  assert.equal(words.number, '第 2 章');
  assert.equal(words.title, '堅守陣地');
  assert.ok(words.goal.length > 0);
  assert.equal(words.hint, '按任意鍵開始', 'a key starts the run here, so the card says so');
});

function fakeNode() {
  const node = {
    hidden: false, textContent: '', children: [], className: '',
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild(child) { node.children.push(child); return child; },
    remove() {},
  };
  return node;
}

test('ChapterTitleCard is hidden outside the lobby and keeps the plain start layer away while it shows', () => {
  const i18n = new I18n();
  const card = new ChapterTitleCard({ createElement: fakeNode }, { id: 'ch2', number: 2 }, { i18n });
  assert.equal(card.el.hidden, true);
  assert.equal(card.blocksStart, false);
  card.sync({ state: 'lobby' });
  assert.equal(card.el.hidden, false);
  assert.equal(card.blocksStart, true);
  assert.equal(card.title.textContent, '堅守陣地');
  assert.equal(card.number.textContent, '第 2 章');
  i18n.setLocale('en');
  assert.equal(card.title.textContent, 'Hold the Gate');
  card.sync({ state: 'playing' });
  assert.equal(card.el.hidden, true);
  assert.equal(card.blocksStart, false);
});
