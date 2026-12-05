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
    key(key, target = null, extra = {}) {
      const event = { key, target, ...extra, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} };
      for (const listener of listeners.keydown ?? []) listener(event);
      return event;
    },
  };
}

function settingsStore() {
  const store = new Map();
  return new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
}

const visibleOf = menu => () => menu.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden);
const soloOf = screen => screen.children.find(node => node.className === 'hud-menu-actions').children[0];
const pressC = (doc, times) => { for (let press = 0; press < times; press++) doc.key('c', null, { code: 'KeyC' }); };

test('single player starts the story at chapter one, after the cutscene check, once per press', async () => {
  const doc = fakeDoc();
  const launched = [];
  let answer;
  const openings = { ready: new Promise(resolve => { answer = resolve; }), has: () => false };
  const chapters = {
    catalog: ChapterCatalog.standard(), openings, currentLevel: 'ch2',
    launcher: { launch: (chapter, start) => { launched.push(chapter.id); return 'opening'; } },
  };
  const menu = new MenuHud(doc, null, { settings: settingsStore(), i18n: new I18n(), chapters });
  menu.sync({ state: 'lobby' });
  const visible = visibleOf(menu);
  const solo = soloOf(visible());
  solo.onclick();
  solo.onclick();
  assert.deepEqual(launched, [], 'it waits for the answer about cutscenes');
  assert.equal(visible().attributes['aria-label'], '404 HUANG NOT FOUND', 'no chapter select in between');
  answer();
  await openings.ready;
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(launched, ['ch1'], 'chapter one, launched once for two quick presses');
  solo.onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(launched, ['ch1', 'ch1'], 'a later press launches again');
  menu.dispose();
});

test('the chapter select hides behind C five times on the main menu; ?chapters=1 opens it from single player', () => {
  const doc = fakeDoc();
  const chapters = {
    catalog: ChapterCatalog.standard(), openings: null, currentLevel: 'ch2', launcher: { launch: () => 'level' },
  };
  const menu = new MenuHud(doc, null, { settings: settingsStore(), i18n: new I18n(), chapters });
  menu.sync({ state: 'lobby' });
  const visible = visibleOf(menu);
  const main = visible();
  const hints = JSON.stringify(menu.hints.el.children.map(node => node.textContent));
  assert.doesNotMatch(hints, /C/, 'no key hint gives the secret away');
  pressC(doc, 4);
  assert.equal(visible(), main, 'four presses are not enough');
  doc.key('ArrowDown');
  pressC(doc, 4);
  assert.equal(visible(), main, 'another key in between starts over');
  pressC(doc, 1);
  assert.equal(visible().attributes['aria-label'], '選擇章節');
  pressC(doc, 5);
  assert.equal(visible().attributes['aria-label'], '選擇章節', 'the secret belongs to the main menu only');
  doc.key('Escape');
  assert.equal(visible(), main);
  const field = { matches: selector => selector.includes('input') };
  for (let press = 0; press < 5; press++) doc.key('c', field, { code: 'KeyC' });
  assert.equal(visible(), main, 'c typed into a text field is not the secret');
  menu.dispose();

  const plain = new MenuHud(fakeDoc(), null, { settings: settingsStore(), i18n: new I18n() });
  const plainDoc = plain.doc;
  plain.sync({ state: 'lobby' });
  pressC(plainDoc, 5);
  assert.equal(visibleOf(plain)().attributes['aria-label'], '404 HUANG NOT FOUND', 'no chapters, no secret');
  plain.dispose();

  const demo = new MenuHud(fakeDoc(), null, { settings: settingsStore(), i18n: new I18n(), chapters: { ...chapters, selectable: true } });
  demo.sync({ state: 'lobby' });
  soloOf(visibleOf(demo)()).onclick();
  assert.equal(visibleOf(demo)().attributes['aria-label'], '選擇章節');
  demo.dispose();
});

test('the chapter select sends a choice to the launcher', () => {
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
  const visible = visibleOf(menu);
  pressC(doc, 5);
  assert.equal(started, 0);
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
