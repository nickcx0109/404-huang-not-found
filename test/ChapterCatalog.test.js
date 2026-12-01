import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../web/js/level/chapters.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

const file = path => fileURLToPath(new URL('../' + path, import.meta.url));

test('the story has three chapters, each with a level file, a picture and words in both languages', () => {
  const catalog = ChapterCatalog.standard();
  assert.deepEqual(catalog.list().map(chapter => chapter.id), ['ch1', 'ch2', 'ch3']);
  assert.deepEqual(catalog.list().map(chapter => chapter.number), [1, 2, 3]);
  for (const chapter of CHAPTERS) {
    for (const level of chapter.levels) {
      assert.ok(existsSync(file('web/levels/' + level + '.json')), level + '.json exists');
    }
    assert.ok(existsSync(file('web/assets/ui/chapter-' + chapter.id + '.jpg')), chapter.id + ' has a picture');
    for (const table of [zhTW, en]) {
      assert.ok(table['chapter.' + chapter.id + '.title'], chapter.id + ' has a title');
      assert.ok(table['chapter.' + chapter.id + '.goal'], chapter.id + ' has a goal');
    }
    if (chapter.opening) {
      assert.ok(existsSync(file('web/assets/cutscenes/' + chapter.opening + '.json')), 'a named opening is in the repository');
    }
  }
  assert.equal(JSON.parse(readFileSync(file('web/levels/ch2.json'), 'utf8')).name, 'ch2');
});

test('ChapterCatalog finds the chapter of any of its levels and refuses bad records', () => {
  const catalog = ChapterCatalog.standard();
  assert.equal(catalog.ofLevel('ch3_roof').id, 'ch3', 'the floors of headquarters are one chapter');
  assert.equal(catalog.ofLevel('test'), null);
  assert.equal(catalog.startsAt('ch3'), true);
  assert.equal(catalog.startsAt('ch3_2f'), false);
  assert.equal(catalog.byId('ch2').level, 'ch2');
  assert.throws(() => catalog.register({ id: 'ch2', number: 9, level: 'x' }), /Duplicate chapter/);
  assert.throws(() => new ChapterCatalog().register({ id: 'a' }), /needs an id and a level/);
  assert.throws(() => new ChapterCatalog().register({ id: 'a', number: 1, level: 'a', levels: ['b'] }), /first level/);
  const custom = new ChapterCatalog().register({ id: 'late', number: 2, level: 'b' }).register({ id: 'early', number: 1, level: 'a' });
  assert.deepEqual(custom.list().map(chapter => chapter.id), ['early', 'late'], 'listed in story order');
  assert.deepEqual(custom.byId('late').levels, ['b']);
  assert.equal(custom.byId('late').opening, null);
});
