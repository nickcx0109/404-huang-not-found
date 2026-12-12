import test from 'node:test';
import assert from 'node:assert/strict';
import { PauseHud } from '../web/js/ui/hud/PauseHud.js';
import { Settings } from '../web/js/core/Settings.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { LocalPauseMenu } from '../web/js/ui/hud/pause/LocalPauseMenu.js';
import { OnlinePauseMenu } from '../web/js/ui/hud/pause/OnlinePauseMenu.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', innerHTML: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0, style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); child.parentElement = node; return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() { node.focused++; },
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode, pointerLockElement: null, addEventListener() {}, removeEventListener() {} });

test('the unlocked-mouse screen says the game is on until the player has played, then it is a pause', () => {
  const i18n = new I18n();
  assert.deepEqual(PauseHud.describe(false, i18n), { title: '遊戲開始', resume: '進入遊戲' });
  assert.deepEqual(PauseHud.describe(true, i18n), { title: '暫停', resume: '繼續遊戲' });
  const doc = fakeDoc();
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const pause = new PauseHud(doc, settings, null, { i18n });
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.el.hidden, false, 'the game began while the mouse was free');
  assert.equal(pause.resumeButton.textContent, '進入遊戲');
  doc.pointerLockElement = {};
  pause.setStartVisible(false);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.el.hidden, true);
  doc.pointerLockElement = null;
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.resumeButton.textContent, '繼續遊戲', 'after playing, a free mouse is a pause');
  pause.dispose();
});

test('on the pause screen Tab and the arrows walk the controls, and Esc goes back', () => {
  const listeners = [];
  const doc = { createElement: fakeNode, pointerLockElement: null, activeElement: null,
    addEventListener: (type, listener) => listeners.push(listener), removeEventListener() {} };
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const pause = new PauseHud(doc, settings, null, { i18n: new I18n() });
  const moved = [];
  pause.pause.focus = step => moved.push(['pause', step]);
  pause.settings.focus = step => moved.push(['settings', step]);
  const press = (key, extra = {}) => {
    const event = { key, target: null, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra };
    for (const listener of listeners) listener(event);
    return event;
  };
  assert.equal(press('ArrowDown').prevented, false, 'a hidden pause screen takes no keys');
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  moved.length = 0;
  assert.equal(press('ArrowDown').prevented, true);
  assert.equal(press('Tab', { shiftKey: true }).prevented, true, 'Tab stays on the screen');
  assert.deepEqual(moved, [['pause', 1], ['pause', -1]]);
  pause.settingsButton.onclick();
  moved.length = 0;
  press('ArrowUp');
  assert.deepEqual(moved.at(-1), ['settings', -1], 'the same keys work in the settings opened from the pause');
  assert.equal(press('ArrowLeft', { target: { matches: selector => selector.includes('[role="tab"]') } }).prevented, false, 'the tabs keep left and right');
  assert.equal(press('w').prevented, false);
  assert.equal(press('Escape').prevented, true);
  moved.length = 0;
  press('ArrowDown');
  assert.deepEqual(moved, [['pause', 1]], 'Esc went back from the settings to the pause screen');
  pause.dispose();
});

function build(menu, i18n = new I18n()) {
  const doc = fakeDoc();
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const options = menu ? { i18n, menu } : { i18n };
  return { doc, pause: new PauseHud(doc, settings, null, options), i18n };
}

function visibleText(node) {
  if (node.hidden) return '';
  return [node.textContent, ...node.children.map(visibleText)].join('|');
}

function emitted(bus) {
  const seen = [];
  for (const name of Object.values(EVENTS)) bus.on(name, () => seen.push(name));
  return seen;
}

test('without a menu the pause screen has no exits and a hidden note', () => {
  const { pause } = build();
  assert.deepEqual(pause.exits.ids, []);
  assert.equal(pause.note.hidden, true);
  // title, note, and the resume/settings actions.
  assert.equal(pause.pause.el.children.length, 3);
  pause.dispose();
});

test('the single-player menu adds restart and main menu, which announce on the bus', () => {
  const { pause, i18n } = build(new LocalPauseMenu());
  const bus = new EventBus();
  const seen = emitted(bus);
  pause.bind(bus);
  assert.equal(pause.exits.button('restart').textContent, '重新開始');
  assert.equal(pause.exits.button('main-menu').textContent, '回到主畫面');
  assert.equal(pause.exits.button('nope'), null);
  pause.exits.button('restart').onclick();
  assert.deepEqual(seen, [EVENTS.PAUSE_RESTART_REQUESTED]);
  i18n.setLocale('en');
  assert.equal(pause.exits.button('restart').textContent, 'Restart');
  assert.equal(pause.exits.button('main-menu').textContent, 'Main Menu');
  assert.equal(pause.note.hidden, true);
  pause.dispose();
});

test('the online menu says the game is still running and never says pause', () => {
  const { doc, pause } = build(new OnlinePauseMenu());
  const bus = new EventBus();
  const seen = emitted(bus);
  pause.bind(bus);
  assert.equal(pause.exits.button('leave-team').textContent, '離開隊伍');
  pause.exits.button('leave-team').onclick();
  assert.deepEqual(seen, [EVENTS.MENU_REQUESTED]);
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  doc.pointerLockElement = {};
  pause.setStartVisible(false);
  pause.sync({ state: 'playing', connection: 'open' });
  doc.pointerLockElement = null;
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.pause.titleEl.textContent, '選單（線上進行中）');
  assert.equal(pause.resumeButton.textContent, '回到遊戲');
  assert.equal(pause.note.hidden, false);
  assert.equal(pause.note.textContent, '線上遊戲不會暫停：隊友和殭屍都還在行動。');
  // The note itself denies the pause; every other visible word must not claim one.
  const claims = visibleText(pause.el).split('|').filter(text => text !== pause.note.textContent).join('|');
  assert.ok(!claims.includes('暫停'), claims);
  pause.dispose();
});

test('the exit buttons live inside the screen the focus ring walks, and dispose releases them', () => {
  const { pause } = build(new LocalPauseMenu());
  const bus = new EventBus();
  const seen = emitted(bus);
  pause.bind(bus);
  const buttons = [pause.exits.button('restart'), pause.exits.button('main-menu')];
  for (const button of buttons) {
    assert.ok(pause.pause.el.children.some(child => child.children.includes(button)), 'inside the pause screen element');
  }
  pause.dispose();
  for (const button of buttons) assert.equal(button.onclick, null);
  assert.deepEqual(seen, []);
});

import { PauseMenu } from '../web/js/ui/hud/pause/PauseMenu.js';
import { PauseEntry, EventPauseEntry } from '../web/js/ui/hud/pause/PauseEntry.js';

test('a pause entry can be disabled by the status, and a menu\'s note can follow it (G74)', () => {
  class Picky extends EventPauseEntry {
    enabled(status) { return !status.down; }
  }
  class PickyMenu extends PauseMenu {
    entries() { return [new Picky('picky', 'pause.restart', 'e'), new EventPauseEntry('plain', 'pause.mainMenu', 'f')]; }
    noteFor(status) { return status.down ? 'pause.onlineNote' : null; }
  }
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const pause = new PauseHud(fakeDoc(), settings, null, { i18n: new I18n(), menu: new PickyMenu() });
  const picky = () => pause.exits.button('picky');
  assert.equal(pause.note.hidden, true);
  pause.sync({ state: 'playing', connection: 'open', down: true });
  assert.equal(picky().disabled, true);
  assert.equal(pause.exits.button('plain').disabled, false, 'an entry that says nothing stays enabled');
  assert.equal(pause.note.hidden, false);
  assert.equal(pause.note.textContent, new I18n().t('pause.onlineNote'));
  pause.sync({ state: 'playing', connection: 'open', down: false });
  assert.equal(picky().disabled, false);
  assert.equal(pause.note.hidden, true);
  pause.dispose();
});

test('the online pause keeps its fixed note and every entry enabled whatever the status says', () => {
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const pause = new PauseHud(fakeDoc(), settings, null, { i18n: new I18n(), menu: new OnlinePauseMenu() });
  const words = pause.note.textContent;
  assert.notEqual(words, '');
  pause.sync({ state: 'playing', connection: 'open', down: true, mates: [{ down: true }] });
  assert.equal(pause.note.textContent, words);
  assert.equal(pause.note.hidden, false);
  assert.equal(pause.exits.button('leave-team').disabled, false);
  pause.dispose();
});

test('PauseEntry.enabled is true by default', () => {
  class Bare extends PauseEntry {}
  assert.equal(new Bare('x', 'k').enabled({ state: 'anything' }), true);
  assert.equal(new PauseMenu().noteFor({}), null);
  assert.equal(new OnlinePauseMenu().noteFor({}), 'pause.onlineNote');
});

test('offersResume follows the pause layer, which is what the plain start prompt hides behind', () => {
  const { pause } = build();
  assert.equal(pause.offersResume, false);
  pause.setStartVisible(true);
  pause.sync({ state: 'playing' });
  assert.equal(pause.offersResume, true);
  assert.equal(pause.blocksStart, true);
  pause.dispose();
});

test('a click on the empty part of the pause layer resumes, a click on a control does not', () => {
  const { pause } = build();
  let resumed = 0;
  pause.onStartClick(() => { resumed++; });
  pause.setStartVisible(true);
  pause.sync({ state: 'playing' });
  const click = target => pause.el.dispatch('click', { target });
  click(pause.el);
  assert.equal(resumed, 1, 'the dark backdrop');
  click(pause.pause.titleEl);
  assert.equal(resumed, 2, 'the panel text');
  click(pause.settingsButton);
  click(pause.resumeButton);
  assert.equal(resumed, 2, 'buttons act on their own (the resume button calls resume through onclick)');
  pause.settingsButton.onclick();
  click(pause.el);
  assert.equal(resumed, 2, 'the settings screen is not a resume click');
  pause.dispose();
});

test('clickResumes ignores controls and anything inside them', () => {
  const root = { tag: 'div', parentElement: null };
  const label = { tagName: 'LABEL', parentElement: root };
  assert.equal(PauseHud.clickResumes(root, root), true);
  assert.equal(PauseHud.clickResumes({ tag: 'span', parentElement: label }, root), false);
  assert.equal(PauseHud.clickResumes({ tag: 'p', parentElement: root }, root), true);
});
