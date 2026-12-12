import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { ChapterCard } from '../web/js/ui/hud/menu/ChapterCard.js';
import { ChapterSelectScreen } from '../web/js/ui/hud/ChapterSelectScreen.js';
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

const picture = chapter => 'pictures/' + chapter.id + '.jpg';

test('ChapterCard shows the number, the name and the goal, and says when a cutscene comes first', () => {
  const i18n = new I18n();
  const chapter = ChapterCatalog.standard().byId('ch2');
  assert.deepEqual(ChapterCard.describe(chapter, i18n),
    { number: '第 2 章', title: '堅守陣地', goal: '守住公司總部的大門，撐到開鎖完成。', tag: '', action: '開始' });
  assert.equal(ChapterCard.describe(chapter, i18n, { opening: true }).tag, '先播開場過場');
  const chosen = [];
  const card = new ChapterCard(fakeDoc(), chapter, { i18n, picture: picture(chapter), onChoose: picked => chosen.push(picked.id) });
  assert.equal(card.el.type, 'button');
  assert.equal(card.picture.src, 'pictures/ch2.jpg');
  assert.equal(card.picture.alt, '', 'the picture is decoration; the words carry the meaning');
  assert.equal(card.tag.hidden, true);
  assert.equal(card.action.textContent, '開始', 'the card says what pressing it does');
  card.el.onclick();
  assert.deepEqual(chosen, ['ch2']);
  card.el.dispatch('pointerenter');
  assert.equal(card.el.focused, 1);
  card.setOpening(true, i18n);
  assert.equal(card.tag.hidden, false);
  i18n.setLocale('en');
  card.retranslate(i18n);
  assert.deepEqual([card.number.textContent, card.title.textContent, card.tag.textContent], ['CHAPTER 2', 'Hold the Gate', 'Opens with a cutscene']);
});

test('ChapterSelectScreen lists every chapter and offers the loaded level only when it starts no chapter', () => {
  const i18n = new I18n();
  const catalog = ChapterCatalog.standard();
  const calls = [];
  const make = (currentLevel, openings = null) => new ChapterSelectScreen(fakeDoc(), {
    catalog, openings, currentLevel, i18n, picture,
    onChoose: chapter => calls.push('choose ' + chapter.id),
    onPlayCurrent: () => calls.push('current'),
    onBack: () => calls.push('back'),
  });
  const onChapter = make('ch2');
  assert.deepEqual(onChapter.cards.map(card => card.title.textContent), ['逃離森林', '堅守陣地', '總部救人']);
  assert.equal(onChapter.currentButton, null, 'the loaded level is a chapter: its card is enough');
  onChapter.cards[2].el.onclick();
  onChapter.backButton.onclick();
  assert.deepEqual(calls, ['choose ch3', 'back']);

  const onTest = make('test', { has: chapter => chapter.id === 'ch1' });
  assert.equal(onTest.currentButton.textContent, '直接玩目前載入的關卡（test）');
  onTest.currentButton.onclick();
  assert.equal(calls.at(-1), 'current');
  assert.equal(make('ch3_2f').currentButton.textContent, '直接玩目前載入的關卡（ch3_2f）', 'an upper floor can be played as it is');
  onTest.enter();
  assert.deepEqual(onTest.cards.map(card => card.tag.hidden), [false, true, true], 'the cutscene tag follows what the server has');
  i18n.setLocale('en');
  assert.equal(onTest.titleEl.textContent, 'CHOOSE A CHAPTER');
  assert.equal(onTest.backButton.textContent, 'Back');
  assert.equal(onTest.cards[0].title.textContent, 'Escape the Forest');
});
