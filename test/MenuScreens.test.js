import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamSeats, TEAM_SIZE } from '../web/js/ui/hud/logic/TeamSeats.js';
import { SeatCard } from '../web/js/ui/hud/menu/SeatCard.js';
import { MenuEntry } from '../web/js/ui/hud/menu/MenuEntry.js';
import { KeyHints } from '../web/js/ui/hud/menu/KeyHints.js';
import { MainMenuScreen } from '../web/js/ui/hud/MainMenuScreen.js';
import { MenuHud } from '../web/js/ui/hud/MenuHud.js';
import { Settings } from '../web/js/core/Settings.js';
import { I18n } from '../web/js/i18n/I18n.js';

/** A stand-in for a DOM node: enough for the menu classes, which only build and label nodes. */
function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0,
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

function fakeDoc() {
  const listeners = {};
  return {
    createElement: fakeNode,
    activeElement: null,
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    removeEventListener(type, listener) { listeners[type] = (listeners[type] ?? []).filter(item => item !== listener); },
    key(key, shiftKey = false) {
      const event = { key, shiftKey, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} };
      for (const listener of listeners.keydown ?? []) listener(event);
      return event;
    },
  };
}

test('TeamSeats gives every place of the room a seat: you, a teammate, or empty', () => {
  assert.equal(TEAM_SIZE, 3);
  const seats = TeamSeats.arrange([
    { id: 'p1', name: 'Ann', host: true, you: false },
    { id: 'p2', name: 'Bo', host: false, you: true },
  ]);
  assert.deepEqual(seats, [
    { slot: 1, state: 'mate', name: 'Ann', host: true, ready: false, id: 'p1', bot: false },
    { slot: 2, state: 'you', name: 'Bo', host: false, ready: false, id: 'p2', bot: false },
    { slot: 3, state: 'empty', name: '', host: false, ready: false, id: null, bot: false },
  ]);
  assert.equal(TeamSeats.free(seats), 1);
  assert.equal(TeamSeats.free(TeamSeats.arrange(null)), 3, 'no roster yet: every seat is free');
  assert.equal(TeamSeats.arrange([{ name: 'Ann', displayId: 'ANN#0042' }])[0].name, 'Ann', 'the serial number of the game ID is never shown');
  assert.equal(TeamSeats.arrange([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }]).length, 3, 'a fourth player has no seat');
  assert.equal(TeamSeats.arrange([], 2).length, 2);
});

test('SeatCard prints the name and the host and you tags, or that the seat waits for someone', () => {
  const i18n = new I18n();
  const [host, you, empty] = TeamSeats.arrange([{ name: 'Ann', host: true }, { name: 'Bo', you: true }]);
  assert.deepEqual(SeatCard.describe(host, i18n), { name: 'Ann', host: '房主', you: '', ready: '', bot: '' });
  assert.deepEqual(SeatCard.describe(you, i18n), { name: 'Bo', host: '', you: '你', ready: '', bot: '' });
  assert.deepEqual(SeatCard.describe(empty, i18n), { name: '等待加入…', host: '', you: '', ready: '', bot: '' });
  i18n.setLocale('en');
  assert.deepEqual(SeatCard.describe({ slot: 1, state: 'you', name: 'Bo', host: true }, i18n), { name: 'Bo', host: 'HOST', you: 'YOU', ready: '', bot: '' });
  assert.deepEqual(SeatCard.describe({ slot: 2, state: 'mate', name: 'Ann', host: false, ready: true }, i18n),
    { name: 'Ann', host: '', you: '', ready: 'READY', bot: '' }, 'a teammate who is ready to play again says so');

  const card = new SeatCard(fakeDoc(), 2);
  assert.equal(card.number.textContent, '2');
  assert.equal(card.el.className, 'hud-seat hud-net-player is-slot-2');
  card.show(you, i18n, 'Bo (You)');
  assert.equal(card.name.textContent, 'Bo');
  assert.deepEqual([card.host.hidden, card.you.hidden], [true, false]);
  assert.equal(card.el.classList.contains('is-you'), true);
  assert.equal(card.el.attributes['aria-label'], 'Bo (You)');
  card.show(empty, i18n, 'Waiting to join…');
  assert.equal(card.name.textContent, 'Waiting to join…');
  assert.deepEqual([card.host.hidden, card.you.hidden], [true, true]);
  assert.equal(card.el.classList.contains('is-empty'), true);
  assert.equal(card.el.classList.contains('is-you'), false, 'the seat forgets who sat there');
});

test('MenuEntry shows the name of an action and its note, and follows the language', () => {
  const i18n = new I18n();
  let activated = 0;
  const action = { labelKey: 'menu.multiplayer', activate: () => { activated++; } };
  assert.deepEqual(MenuEntry.describe(action, i18n), { label: '多人模式', note: '最多 3 人，開隊或輸入編號加入' });
  assert.deepEqual(MenuEntry.describe({ labelKey: 'menu.back' }, i18n), { label: '返回', note: '' }, 'no note in the table: none shown');
  assert.deepEqual(MenuEntry.describe({ label: 'Plain' }, i18n), { label: 'Plain', note: '' });
  assert.equal(MenuEntry.describe({ labelKey: 'menu.back', noteKey: 'menu.solo.note' }, i18n).note, '從第一章開始，可以帶 AI 隊友');

  const entry = new MenuEntry(fakeDoc(), action, i18n);
  assert.equal(entry.el.type, 'button');
  assert.equal(entry.label.textContent, '多人模式');
  assert.equal(entry.note.hidden, false);
  entry.el.onclick();
  assert.equal(activated, 1);
  entry.el.dispatch('pointerenter');
  assert.equal(entry.el.focused, 1, 'the line under the pointer takes the focus, so only one line is lit');
  i18n.setLocale('en');
  entry.retranslate(i18n);
  assert.equal(entry.label.textContent, 'Multiplayer');
  assert.match(entry.note.textContent, /Up to 3 players/);
  entry.dispose();
  assert.equal(entry.el.onclick, null);
});

test('KeyHints lists the keys with their meaning and can hide one', () => {
  const i18n = new I18n();
  const hints = new KeyHints(fakeDoc(), [
    { id: 'move', keys: ['↑', '↓'], labelKey: 'menu.hint.move' },
    { id: 'back', keys: ['Esc'], labelKey: 'menu.hint.back' },
  ], i18n);
  const [move, back] = hints.el.children;
  assert.deepEqual(move.children.map(node => node.textContent), ['↑', '↓', '選擇']);
  assert.deepEqual(back.children.map(node => node.textContent), ['Esc', '返回']);
  hints.show('back', false);
  assert.equal(back.hidden, true);
  hints.show('back', true);
  assert.equal(back.hidden, false);
  hints.show('no-such-hint', false);
  i18n.setLocale('en');
  hints.retranslate();
  assert.equal(move.children.at(-1).textContent, 'Select');
});

test('MainMenuScreen sets the name in two parts and has one entry per action', () => {
  assert.deepEqual(MainMenuScreen.splitTitle('404 HUANG NOT FOUND'), { code: '404', name: 'HUANG NOT FOUND' });
  assert.deepEqual(MainMenuScreen.splitTitle('TITLE'), { code: '', name: 'TITLE' });
  assert.deepEqual(MainMenuScreen.splitTitle(null), { code: '', name: '' });

  const i18n = new I18n();
  const actions = [
    { id: 'solo', labelKey: 'menu.solo', activate() {} },
    { id: 'settings', labelKey: 'menu.settings', activate() {} },
  ];
  const screen = new MainMenuScreen(fakeDoc(), actions, { i18n });
  assert.equal(screen.titleCode.textContent, '404');
  assert.equal(screen.titleName.textContent, 'HUANG NOT FOUND');
  assert.equal(screen.el.attributes['aria-label'], '404 HUANG NOT FOUND');
  assert.deepEqual(screen.entries.map(entry => entry.label.textContent), ['單人模式', '設定']);
  screen.sync({ goal: 'HOLD THE GATE UNTIL THE LOCK OPENS' });
  assert.equal(screen.tagline.textContent, '撐過屍潮', 'not the objective of the level behind the menu');
  i18n.setLocale('en');
  assert.deepEqual(screen.entries.map(entry => entry.label.textContent), ['Solo Play', 'Settings']);
  assert.equal(screen.tagline.textContent, 'SURVIVE THE WAVES');
});

test('MenuHud shows the Esc hint only where there is a way back', () => {
  const doc = fakeDoc();
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const i18n = new I18n();
  const menu = new MenuHud(doc, null, { settings, i18n });
  const back = menu.hints.el.children.at(-1);
  menu.sync({ state: 'lobby' });
  assert.equal(menu.el.hidden, false);
  assert.equal(back.hidden, true, 'the first screen has nowhere to go back to');
  menu.go('settings');
  menu.sync({ state: 'lobby' });
  assert.equal(back.hidden, false);
  assert.equal(doc.key('Escape').prevented, true);
  menu.sync({ state: 'lobby' });
  assert.equal(back.hidden, true, 'Esc went back to the first screen');
  assert.equal(doc.key('Tab').prevented, true, 'Tab is kept inside the menu');
  assert.equal(doc.key('Tab', true).prevented, true);
  assert.equal(doc.key('ArrowDown').prevented, true);
  assert.equal(doc.key('a').prevented, false, 'other keys are left alone');
  i18n.setLocale('en');
  assert.equal(back.children.at(-1).textContent, 'Back');
  menu.sync({ state: 'playing' });
  assert.equal(doc.key('Tab').prevented, false, 'a hidden menu does not take keys');
  assert.equal(menu.el.hidden, true);
  menu.dispose();
});
