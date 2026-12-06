import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterChoice } from '../web/js/ui/hud/logic/ChapterChoice.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { I18n } from '../web/js/i18n/I18n.js';

const catalog = ChapterCatalog.standard();

test('a page inside a chapter preselects it with the chapter\'s first level', () => {
  const choice = new ChapterChoice(catalog, 'ch3_2f');
  assert.equal(choice.selected.id, 'ch3');
  assert.equal(choice.level, 'ch3');
  assert.deepEqual(choice.chapters.map(chapter => chapter.id), ['ch1', 'ch2', 'ch3']);
});

test('a page outside every chapter selects nothing and keeps its own level', () => {
  const choice = new ChapterChoice(catalog, 'test');
  assert.equal(choice.selected, null);
  assert.equal(choice.level, 'test');
  assert.equal(new ChapterChoice(catalog, null).level, null);
});

test('choose selects a chapter, and ignores anything else', () => {
  const choice = new ChapterChoice(catalog, 'test');
  assert.equal(choice.choose('ch2'), true);
  assert.equal(choice.level, 'ch2');
  assert.equal(choice.choose('nope'), false);
  assert.equal(choice.selected.id, 'ch2', 'unchanged');
});

test('labels follow the language', () => {
  const i18n = new I18n();
  const ch2 = catalog.byId('ch2');
  assert.equal(ChapterChoice.label(ch2, i18n), '第 2 章　堅守陣地');
  i18n.setLocale('en');
  assert.equal(ChapterChoice.label(ch2, i18n), 'CHAPTER 2 · Hold the Gate');
});

test('roomLine names the chapter of any of its levels, else is empty', () => {
  const i18n = new I18n();
  assert.equal(ChapterChoice.roomLine('ch3_roof', i18n), '章節：第 3 章　總部救人');
  assert.equal(ChapterChoice.roomLine('test', i18n), '');
  assert.equal(ChapterChoice.roomLine(null, i18n), '');
});
