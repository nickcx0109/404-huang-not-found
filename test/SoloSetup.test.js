import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { MenuHud } from '../web/js/ui/hud/MenuHud.js';
import { SoloSetupScreen } from '../web/js/ui/hud/SoloSetupScreen.js';
import { TeammatePicker } from '../web/js/ui/hud/menu/TeammatePicker.js';
import { Settings } from '../web/js/core/Settings.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0, className: '',
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); child.parentElement = node; return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener() {},
    remove() {},
    focus() { node.focused++; node.ownerDoc.activeElement = node; },
  };
  return node;
}

function fakeDoc() {
  const listeners = {};
  const doc = {
    activeElement: null,
    createElement(tag) { const node = fakeNode(tag); node.ownerDoc = doc; return node; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    removeEventListener() {},
    key(key) {
      const event = { key, target: null, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} };
      for (const listener of listeners.keydown ?? []) listener(event);
      return event;
    },
  };
  return doc;
}

function settingsStore() {
  const store = new Map();
  return new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
}

test('TeammatePicker marks the saved count, saves a choice and follows the language', () => {
  const settings = settingsStore();
  const i18n = new I18n();
  settings.set('aiTeammates', 1);
  const picker = new TeammatePicker(fakeDoc(), settings, { i18n });
  const pressed = () => [...picker.buttons.values()].map(button => button.attributes['aria-pressed']);
  assert.deepEqual(pressed(), ['false', 'true', 'false']);
  assert.equal(picker.buttons.get(2).textContent, '2 位');
  picker.buttons.get(2).onclick();
  assert.equal(settings.get('aiTeammates'), 2);
  assert.deepEqual(pressed(), ['false', 'false', 'true']);
  assert.equal(picker.buttons.get(2).classList.contains('is-selected'), true);
  i18n.setLocale('en');
  picker.retranslate();
  assert.deepEqual([...picker.buttons.values()].map(button => button.textContent), ['None', 'One', 'Two']);
  assert.equal(picker.label.textContent, 'AI teammates');
  picker.dispose();
  assert.equal(picker.buttons.get(0).onclick, null);
});

test('SoloSetupScreen focuses 「開始」, starts once, goes back, and walks the counts with the arrows', () => {
  const doc = fakeDoc();
  const calls = [];
  const settings = settingsStore();
  const screen = new SoloSetupScreen(doc, { settings, onStart: () => calls.push('start'), onBack: () => calls.push('back'), i18n: new I18n() });
  assert.equal(screen.titleEl.textContent, '單人模式');
  settings.set('aiTeammates', 2);
  screen.enter();
  assert.equal(screen.el.hidden, false);
  assert.equal(doc.activeElement, screen.startButton);
  assert.equal(screen.picker.buttons.get(2).attributes['aria-pressed'], 'true', 'enter() reads the setting again');
  assert.equal(screen.onKey({ key: 'ArrowRight' }), false, 'on 「開始」 the arrows are the menu\'s');
  assert.equal(screen.onKey({ key: 'Escape' }), false, 'Esc is left to the menu');
  screen.picker.buttons.get(0).focus();
  assert.equal(screen.onKey({ key: 'ArrowRight' }), true);
  assert.equal(doc.activeElement, screen.picker.buttons.get(1));
  screen.onKey({ key: 'ArrowLeft' });
  screen.onKey({ key: 'ArrowLeft' });
  assert.equal(doc.activeElement, screen.picker.buttons.get(2), 'it wraps round');
  screen.startButton.onclick();
  screen.backButton.onclick();
  assert.deepEqual(calls, ['start', 'back']);
  assert.equal(screen.startButton.textContent, '開始');
});

test('MenuHud with soloSquad opens the setup screen first; its start is the old single-player start', async () => {
  const doc = fakeDoc();
  const launched = [];
  const chapters = {
    catalog: ChapterCatalog.standard(), openings: null, currentLevel: 'ch2',
    launcher: { launch: chapter => { launched.push(chapter.id); return 'opening'; } },
  };
  const settings = settingsStore();
  const menu = new MenuHud(doc, null, { settings, i18n: new I18n(), chapters, soloSquad: { settings } });
  menu.sync({ state: 'lobby' });
  const visible = () => menu.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden);
  const main = visible();
  main.children.find(node => node.className === 'hud-menu-actions').children[0].onclick();
  assert.equal(visible().attributes['aria-label'], '單人模式');
  assert.notEqual(visible(), main);
  assert.deepEqual(launched, [], 'nothing starts yet');
  doc.key('Escape');
  assert.equal(visible(), main, 'Esc is back to the main menu');
  main.children.find(node => node.className === 'hud-menu-actions').children[0].onclick();
  const setup = visible();
  const start = setup.children.find(node => node.tag === 'button' && node.textContent === '開始');
  start.onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(launched, ['ch1']);
  menu.dispose();
});

test('MenuHud without soloSquad has no setup screen', () => {
  const doc = fakeDoc();
  let started = 0;
  const menu = new MenuHud(doc, null, { settings: settingsStore(), i18n: new I18n() });
  menu.onStartClick(() => { started++; });
  menu.sync({ state: 'lobby' });
  const main = menu.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden);
  main.children.find(node => node.className === 'hud-menu-actions').children[0].onclick();
  assert.equal(started, 1);
  assert.equal(menu.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden), main);
  menu.dispose();
});

import { SoloHeroPicker } from '../web/js/ui/hud/menu/SoloHeroPicker.js';

test('SoloHeroPicker shows three cards, none chosen at first, and saves the pressed one (G73)', () => {
  const settings = settingsStore();
  const i18n = new I18n();
  const picker = new SoloHeroPicker(fakeDoc(), settings, { i18n });
  assert.equal(picker.buttons.length, 3);
  assert.deepEqual(picker.buttons.map(card => card.attributes['aria-pressed']), ['false', 'false', 'false']);
  picker.buttons[1].onclick();
  assert.equal(settings.get('soloHero'), 'B');
  assert.deepEqual(picker.buttons.map(card => card.attributes['aria-pressed']), ['false', 'true', 'false']);
  assert.equal(picker.buttons[1].classList.contains('is-mine'), true);
  picker.buttons[1].onclick();
  assert.equal(settings.get('soloHero'), null, 'pressing the chosen card again gives it up');
  assert.equal(picker.buttons[1].classList.contains('is-mine'), false);
  assert.equal(picker.label.textContent, '你的角色');
  i18n.setLocale?.('en');
  picker.retranslate();
  assert.equal(picker.label.textContent, 'Your hero');
  picker.dispose();
  assert.equal(picker.buttons[0].onclick, null);
});

test('SoloHeroPicker\'s 「不選角色」 goes back to no hero, and is the selected one while none is chosen (G81)', () => {
  const settings = settingsStore();
  const i18n = new I18n();
  const picker = new SoloHeroPicker(fakeDoc(), settings, { i18n });
  const none = picker.clearButton;
  assert.equal(none.textContent, '不選角色');
  assert.equal(none.attributes['aria-pressed'], 'true', 'nothing chosen yet');
  assert.equal(none.classList.contains('is-selected'), true);
  assert.match(none.className, /\bhud-net-chapter\b/, 'the same toggle button as the other rows');
  picker.buttons[2].onclick();
  assert.equal(settings.get('soloHero'), 'C');
  assert.equal(none.attributes['aria-pressed'], 'false');
  assert.equal(none.classList.contains('is-selected'), false);
  none.onclick();
  assert.equal(settings.get('soloHero'), null, 'back to not chosen');
  assert.deepEqual(picker.buttons.map(card => card.attributes['aria-pressed']), ['false', 'false', 'false']);
  assert.equal(none.attributes['aria-pressed'], 'true');
  assert.equal(picker.buttons.length, 3, 'the cards are still the three heroes');
  const children = picker.el.children;
  assert.equal(children.indexOf(none), children.indexOf(picker.note) - 1, 'under the cards, above the note');
  i18n.setLocale('en');
  picker.retranslate();
  assert.equal(none.textContent, 'No hero');
  picker.dispose();
  assert.equal(none.onclick, null);
});

test('SoloSetupScreen: 「不選角色」 is a row of its own for the arrows, under the cards (G81)', () => {
  const doc = fakeDoc();
  const settings = settingsStore();
  settings.set('soloHero', 'A');
  const screen = new SoloSetupScreen(doc, { settings, onStart() {}, onBack() {}, i18n: new I18n() });
  screen.enter();
  assert.deepEqual(screen.rows[1], [screen.heroes.clearButton]);
  screen.heroes.clearButton.focus();
  assert.equal(screen.onKey({ key: 'ArrowRight' }), true);
  assert.equal(doc.activeElement, screen.heroes.clearButton, 'it stays put');
  screen.heroes.clearButton.onclick();
  assert.equal(settings.get('soloHero'), null);
  settings.set('soloHero', 'B');
  screen.enter();
  assert.equal(screen.heroes.clearButton.attributes['aria-pressed'], 'false', 'enter() reads the setting again');
});

test('SoloSetupScreen walks the hero cards and the counts as separate rows (G73)', () => {
  const doc = fakeDoc();
  const screen = new SoloSetupScreen(doc, { settings: settingsStore(), onStart() {}, onBack() {}, i18n: new I18n() });
  screen.enter();
  assert.equal(doc.activeElement, screen.startButton, 'the focus is still on 「開始」');
  const cards = screen.heroes.buttons;
  cards[0].focus();
  assert.equal(screen.onKey({ key: 'ArrowRight' }), true);
  assert.equal(doc.activeElement, cards[1]);
  cards[0].focus();
  screen.onKey({ key: 'ArrowLeft' });
  assert.equal(doc.activeElement, cards[2], 'the row wraps round');
  const counts = [...screen.picker.buttons.values()];
  counts[0].focus();
  screen.onKey({ key: 'ArrowRight' });
  assert.equal(doc.activeElement, counts[1], 'a count button stays in its own row');
  screen.startButton.focus();
  assert.equal(screen.onKey({ key: 'ArrowLeft' }), false);
});

test('the solo dialog MenuHud builds holds the hero row, the count row and the buttons (G73)', () => {
  const settings = settingsStore();
  const menu = new MenuHud(fakeDoc(), null, { settings, i18n: new I18n(), chapters: null, soloSquad: { settings } });
  menu.sync({ state: 'lobby' });
  const classes = [];
  const walk = node => { classes.push(node.className); node.children?.forEach(walk); };
  walk(menu.el);
  assert.ok(classes.some(name => name.includes('hud-heroes')), 'a hero row is in the menu');
  menu.dispose();
});

test('both places that build the menu hand the settings to the solo setup screen: installGameplay and OnlineHost (G70 lesson)', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const file of ['../web/js/play/installGameplay.js', '../web/js/play/OnlineHost.js']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /soloSquad:\s*[^,\n]*settings/, `${file} hands the settings to the solo setup screen`);
  }
});

import { SettingChoicePicker } from '../web/js/ui/hud/menu/SettingChoicePicker.js';

test('SettingChoicePicker is a row of buttons for one setting, with a note that follows the chosen value', () => {
  const settings = settingsStore();
  const i18n = new I18n();
  const picker = new SettingChoicePicker(fakeDoc(), settings, {
    key: 'aiTeammates', values: [0, 1, 2], labelKey: 'solo.teammates.label',
    valueKey: value => 'solo.teammates.' + value, noteKey: value => 'solo.teammates.' + value,
  }, { i18n });
  assert.equal(picker.buttons.size, 3);
  assert.equal(picker.note.textContent, '不帶', 'the note is the first value\'s');
  picker.buttons.get(2).onclick();
  assert.equal(settings.get('aiTeammates'), 2);
  assert.equal(picker.buttons.get(2).attributes['aria-pressed'], 'true');
  assert.equal(picker.buttons.get(0).attributes['aria-pressed'], 'false');
  assert.equal(picker.note.textContent, '2 位', 'the note follows the choice');
  i18n.setLocale('en');
  picker.retranslate();
  assert.equal(picker.note.textContent, 'Two');
  assert.equal(picker.label.textContent, 'AI teammates');
  picker.dispose();
  assert.equal(picker.buttons.get(1).onclick, null);
});

import { SkillPicker } from '../web/js/ui/hud/menu/SkillPicker.js';

test('SkillPicker starts on normal, saves a choice and introduces each level (G74)', () => {
  const settings = settingsStore();
  const i18n = new I18n();
  const picker = new SkillPicker(fakeDoc(), settings, { i18n });
  const pressed = () => [...picker.buttons.values()].map(button => button.attributes['aria-pressed']);
  assert.deepEqual([...picker.buttons.keys()], SkillPicker.LEVELS);
  assert.deepEqual(pressed(), ['false', 'true', 'false']);
  assert.equal(picker.note.textContent, '會開槍，也會尖叫，大致上幫得上忙。');
  picker.buttons.get('expert').onclick();
  assert.equal(settings.get('aiSkill'), 'expert');
  assert.equal(picker.note.textContent, i18n.t('solo.skill.note.expert'));
  assert.deepEqual(pressed(), ['false', 'false', 'true']);
  i18n.setLocale('en');
  picker.retranslate();
  assert.deepEqual([...picker.buttons.values()].map(button => button.textContent), ['Novice', 'Normal', 'Expert']);
  assert.equal(picker.label.textContent, 'AI skill');
});

test('SoloSetupScreen has a third row for the skill that the arrows walk on its own (G74)', () => {
  const doc = fakeDoc();
  const screen = new SoloSetupScreen(doc, { settings: settingsStore(), onStart() {}, onBack() {}, i18n: new I18n() });
  screen.enter();
  const levels = [...screen.skill.buttons.values()];
  levels[0].focus();
  screen.onKey({ key: 'ArrowRight' });
  assert.equal(doc.activeElement, levels[1]);
  screen.onKey({ key: 'ArrowLeft' });
  screen.onKey({ key: 'ArrowLeft' });
  assert.equal(doc.activeElement, levels[2], 'the skill row wraps by itself');
  assert.equal(screen.el.children.indexOf(screen.skill.el) > screen.el.children.indexOf(screen.picker.el), true, 'it is under the AI count');
});
