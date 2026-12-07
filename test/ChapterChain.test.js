import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { ChapterProgression } from '../web/js/level/ChapterProgression.js';
import { ChapterAdvance } from '../web/js/level/ChapterAdvance.js';
import { ChapterStart, RunStart } from '../web/js/play/RunStarts.js';

const settle = () => new Promise(resolve => setImmediate(resolve));

test('ChapterProgression knows which chapter follows a level', () => {
  const progression = new ChapterProgression();
  assert.equal(progression.next('ch1').id, 'ch2');
  assert.equal(progression.next('ch2').id, 'ch3');
  assert.equal(progression.next('ch3_2f'), null, 'the floors of headquarters are the last chapter');
  assert.equal(progression.next('mood'), null, 'outside the story');
  assert.equal(new ChapterProgression(new ChapterCatalog()).next('ch1'), null);
});

function advanceParts(events, log) {
  return {
    events, progression: new ChapterProgression(),
    launcher: { enter: chapter => { log.entered.push(chapter.id); return 'level'; } },
    store: { save: (lvl, state) => { log.saved.push([lvl, state]); return true; } },
    capture: () => ({ health: 55 }),
  };
}

test('ChapterAdvance goes on to the next chapter on victory, carrying what the player has, once', async () => {
  const events = new EventBus();
  const log = { saved: [], entered: [] };
  const parts = advanceParts(events, log);
  const advance = new ChapterAdvance({ ...parts, level: 'ch1' });
  assert.equal(advance.leadsOn, true);
  events.emit(EVENTS.VICTORY, {});
  events.emit(EVENTS.VICTORY, {});
  await settle();
  assert.deepEqual(log.entered, ['ch2']);
  assert.deepEqual(log.saved, [['ch2', { health: 55 }]]);
  advance.dispose();

  const last = new ChapterAdvance({ ...parts, level: 'ch3_roof' });
  assert.equal(last.leadsOn, false);
  assert.equal(await last.advance(), null, 'the last chapter keeps its result screen');
  last.dispose();

  const broken = new ChapterAdvance({ ...parts, level: 'ch1', capture: () => { throw new TypeError('no health'); } });
  log.saved.length = 0;
  assert.equal(await broken.advance(), 'level', 'nothing to carry: the next chapter starts fresh');
  assert.deepEqual(log.saved, [['ch2', null]], 'the store still hears of it, for the teammates');
  broken.dispose();
  events.emit(EVENTS.VICTORY, {});
  await settle();
  assert.deepEqual(log.entered, ['ch2', 'ch2'], 'disposed: no more listening');
});

test('ChapterAdvance plays the next chapter\'s cutscene first and enters the chapter when it is over', async () => {
  const events = new EventBus();
  const log = { saved: [], entered: [], steps: [] };
  const parts = advanceParts(events, log);
  let finish;
  const intermission = { play: chapter => { log.steps.push('play ' + chapter.id); return new Promise(resolve => { finish = resolve; }); } };
  const launcher = { enter: chapter => { log.steps.push('enter ' + chapter.id); return 'level'; } };
  const advance = new ChapterAdvance({ ...parts, launcher, intermission, level: 'ch1' });
  events.emit(EVENTS.VICTORY, {});
  await settle();
  assert.deepEqual(log.steps, ['play ch2'], 'the cutscene plays, the chapter is not entered yet');
  assert.equal(advance.leaving, true);
  assert.deepEqual(log.saved, [['ch2', { health: 55 }]], 'what the player carries is kept before the cutscene');
  assert.equal(await advance.advance(), null, 'a second victory does not start another cutscene');
  finish('skipped');
  await settle();
  assert.deepEqual(log.steps, ['play ch2', 'enter ch2']);
  advance.dispose();
});

test('ChapterAdvance enters the chapter even when the cutscene breaks, and not at all once disposed', async () => {
  const events = new EventBus();
  const log = { saved: [], entered: [] };
  const parts = advanceParts(events, log);
  const broken = new ChapterAdvance({ ...parts, level: 'ch1', intermission: { play: async () => { throw new Error('boom'); } } });
  assert.equal(await broken.advance(), 'level');
  assert.deepEqual(log.entered, ['ch2']);

  let finish;
  const slow = new ChapterAdvance({ ...parts, level: 'ch1', intermission: { play: () => new Promise(resolve => { finish = resolve; }) } });
  const pending = slow.advance();
  slow.dispose();
  finish('ended');
  assert.equal(await pending, null, 'the page was torn down during the cutscene');
  assert.deepEqual(log.entered, ['ch2']);
});

test('a chapter start keeps its own screen when the player carries things in', () => {
  const doc = {};
  const screen = { name: 'chapter 2 start' };
  assert.equal(new ChapterStart(() => screen).continueScreen(doc), screen);
  assert.ok(new ChapterStart(() => screen) instanceof RunStart);
});
