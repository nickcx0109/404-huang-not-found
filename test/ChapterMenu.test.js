import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { MenuHud } from '../web/js/ui/hud/MenuHud.js';
import { Settings } from '../web/js/core/Settings.js';
import { I18n } from '../web/js/i18n/I18n.js';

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
    removeEventListener() {},
    key(key, target = null) {
      const event = { key, target, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} };
      for (const listener of listeners.keydown ?? []) listener(event);
      return event;
    },
  };
}

test('with chapters, single player leads to the chapter select and a choice goes to the launcher', () => {
  const doc = fakeDoc();
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const launched = [];
  let started = 0;
  const chapters = {
    catalog: ChapterCatalog.standard(), openings: null, currentLevel: 'ch2',
    launcher: { launch: (chapter, start) => { launched.push(chapter.id); if (chapter.id === 'ch2') start(); } },
  };
  const menu = new MenuHud(doc, null, { settings, i18n: new I18n(), chapters });
  menu.onStartClick(() => { started++; });
  menu.sync({ state: 'lobby' });
  const visible = () => menu.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden);
  const main = visible();
  const solo = main.children.find(node => node.className === 'hud-menu-actions').children[0];
  solo.onclick();
  assert.equal(started, 0, 'single player no longer starts at once');
  assert.equal(visible().attributes['aria-label'], '選擇章節');
  const cards = visible().children.find(node => node.className === 'hud-chapters').children;
  cards[0].onclick();
  assert.deepEqual(launched, ['ch1']);
  assert.equal(started, 0, 'another chapter is the launcher\'s business');
  cards[1].onclick();
  assert.equal(started, 1, 'the loaded chapter starts through the menu\'s start handler');
  assert.equal(doc.key('ArrowRight').prevented, true, 'left and right walk the row of cards');
  assert.equal(doc.key('ArrowLeft', { matches: selector => selector.includes('input') }).prevented, false, 'but stay with the caret in a text field');
  assert.equal(doc.key('Escape').prevented, true);
  assert.equal(visible().attributes['aria-label'], '404 HUANG NOT FOUND');
  menu.dispose();

  const plain = new MenuHud(fakeDoc(), null, { settings, i18n: new I18n() });
  let direct = 0;
  plain.onStartClick(() => { direct++; });
  plain.sync({ state: 'lobby' });
  plain.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden)
    .children.find(node => node.className === 'hud-menu-actions').children[0].onclick();
  assert.equal(direct, 1, 'without chapters the button starts the loaded level, as before');
  plain.dispose();
});
