import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { ChapterStartScreen } from '../web/js/ui/hud/ChapterStartScreen.js';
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

test('ChapterStartScreen names the chosen chapter and hides once the game runs', () => {
  const i18n = new I18n();
  const chapter = ChapterCatalog.standard().byId('ch1');
  assert.deepEqual(ChapterStartScreen.describeChapter({ state: 'lobby' }, chapter, i18n), {
    title: '第 1 章　找車', summary: '穿過起霧的山路，找到可以離開的車。',
    hint: i18n.t('lobby.hint'), action: '開始',
  });
  assert.equal(ChapterStartScreen.describeChapter({ state: 'playing' }, chapter, i18n), null);
  const screen = new ChapterStartScreen(fakeDoc(), chapter, { i18n });
  let clicks = 0;
  screen.onStartClick(() => { clicks++; });
  screen.sync({ state: 'lobby' });
  assert.equal(screen.el.hidden, false);
  assert.equal(screen.title.textContent, '第 1 章　找車');
  screen.el.onclick();
  assert.equal(clicks, 1, 'a click anywhere starts');
  i18n.setLocale('en');
  assert.equal(screen.title.textContent, 'CHAPTER 1　Find the Car');
  screen.sync({ state: 'playing' });
  assert.equal(screen.el.hidden, true);
});

test('ChapterStartScreen adds 「帶 N 位 AI 隊友」 to the goal only when AI teammates come along (G74)', () => {
  const i18n = new I18n();
  const chapter = ChapterCatalog.standard().list()[0];
  const goal = ChapterStartScreen.describeChapter({ state: 'lobby' }, chapter, i18n).summary;
  assert.equal(ChapterStartScreen.describeChapter({ state: 'lobby', mates: [] }, chapter, i18n).summary, goal);
  assert.equal(ChapterStartScreen.describeChapter({ state: 'lobby', mates: [{}, {}] }, chapter, i18n).summary, goal + '　·　帶 2 位 AI 隊友');
});
