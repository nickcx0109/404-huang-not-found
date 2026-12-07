import test from 'node:test';
import assert from 'node:assert/strict';
import { StartShortcut } from '../web/js/level/StartShortcut.js';

const chapter3 = { id: 'ch3', levels: ['ch3', 'ch3_2f', 'ch3_roof'] };
const catalog = { ofLevel: level => (chapter3.levels.includes(level) ? chapter3 : null) };

test('start=1 opens the start screen of the chapter holding any of its floors', () => {
  const shortcut = StartShortcut.fromSearch('?level=ch3_roof&play=1&start=1');
  assert.equal(shortcut.asked, true);
  assert.equal(shortcut.chapterFor(catalog, 'ch3_roof'), chapter3);
  assert.equal(shortcut.chapterFor(catalog, 'ch3_2f'), chapter3);
  assert.equal(shortcut.chapterFor(catalog, 'test'), null, 'a level outside every chapter keeps the usual flow');
});

test('without start=1 only a chapter ticket opens the start screen', () => {
  for (const search of ['?level=ch3&play=1', '?level=ch3&play=1&start=0', '']) {
    const shortcut = StartShortcut.fromSearch(search);
    assert.equal(shortcut.asked, false, search);
    assert.equal(shortcut.chapterFor(catalog, 'ch3'), null);
    assert.equal(shortcut.chapterFor(catalog, 'ch3', true), chapter3);
  }
});
