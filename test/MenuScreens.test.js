import test from 'node:test';
import assert from 'node:assert/strict';
import { MenuEntry } from '../web/js/ui/hud/menu/MenuEntry.js';
import { MainMenuScreen } from '../web/js/ui/hud/MainMenuScreen.js';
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

test('MenuEntry shows the name of an action and its note, and follows the language', () => {
  const i18n = new I18n();
  let activated = 0;
  const action = { labelKey: 'menu.multiplayer', activate: () => { activated++; } };
  assert.deepEqual(MenuEntry.describe(action, i18n), { label: '多人模式', note: '最多 3 人，開隊或輸入編號加入' });
  assert.deepEqual(MenuEntry.describe({ labelKey: 'menu.back' }, i18n), { label: '返回', note: '' }, 'no note in the table: none shown');
  assert.deepEqual(MenuEntry.describe({ label: 'Plain' }, i18n), { label: 'Plain', note: '' });
  assert.equal(MenuEntry.describe({ labelKey: 'menu.back', noteKey: 'menu.solo.note' }, i18n).note, '一個人撐過屍潮');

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
  assert.equal(screen.goal.textContent, '守住大門直到門鎖解除');
  i18n.setLocale('en');
  assert.deepEqual(screen.entries.map(entry => entry.label.textContent), ['Solo Play', 'Settings']);
  assert.equal(screen.goal.textContent, 'HOLD THE GATE UNTIL THE LOCK OPENS');
});
