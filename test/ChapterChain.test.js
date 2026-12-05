import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { ChapterProgression } from '../web/js/level/ChapterProgression.js';
import { ChapterAdvance } from '../web/js/level/ChapterAdvance.js';
import { ChapterStart, RunStart } from '../web/js/play/RunStarts.js';

test('ChapterProgression knows which chapter follows a level', () => {
  const progression = new ChapterProgression();
  assert.equal(progression.next('ch1').id, 'ch2');
  assert.equal(progression.next('ch2').id, 'ch3');
  assert.equal(progression.next('ch3_2f'), null, 'the floors of headquarters are the last chapter');
  assert.equal(progression.next('mood'), null, 'outside the story');
  assert.equal(new ChapterProgression(new ChapterCatalog()).next('ch1'), null);
});

test('ChapterAdvance goes on to the next chapter on victory, carrying what the player has, once', () => {
  const events = new EventBus();
  const saved = [];
  const launched = [];
  const parts = {
    events, progression: new ChapterProgression(),
    launcher: { launch: (chapter, start) => { launched.push(chapter.id); return 'level'; } },
    store: { save: (lvl, state) => { saved.push([lvl, state]); return true; } },
    capture: () => ({ health: 55 }),
  };
  const advance = new ChapterAdvance({ ...parts, level: 'ch1' });
  assert.equal(advance.leadsOn, true);
  events.emit(EVENTS.VICTORY, {});
  events.emit(EVENTS.VICTORY, {});
  assert.deepEqual(launched, ['ch2']);
  assert.deepEqual(saved, [['ch2', { health: 55 }]]);
  advance.dispose();

  const last = new ChapterAdvance({ ...parts, level: 'ch3_roof' });
  assert.equal(last.leadsOn, false);
  assert.equal(last.advance(), null, 'the last chapter keeps its result screen');
  last.dispose();

  const broken = new ChapterAdvance({ ...parts, level: 'ch1', capture: () => { throw new TypeError('no health'); } });
  saved.length = 0;
  assert.equal(broken.advance(), 'level', 'nothing to carry: the next chapter starts fresh');
  assert.deepEqual(saved, []);
  broken.dispose();
  events.emit(EVENTS.VICTORY, {});
  assert.deepEqual(launched, ['ch2', 'ch2'], 'disposed: no more listening');
});

test('a chapter start keeps its own screen when the player carries things in', () => {
  const doc = {};
  const screen = { name: 'chapter 2 start' };
  assert.equal(new ChapterStart(() => screen).continueScreen(doc), screen);
  assert.ok(new ChapterStart(() => screen) instanceof RunStart);
});

