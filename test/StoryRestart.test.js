import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { GameplayLifecycle, RunEntrance, RESULT_ROUTES } from '../web/js/game/GameplayLifecycle.js';
import { PauseExits } from '../web/js/game/PauseExits.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { ChapterProgression } from '../web/js/level/ChapterProgression.js';
import { ChapterLauncher } from '../web/js/level/ChapterLauncher.js';
import { StoryRestart } from '../web/js/level/StoryRestart.js';

function restartOn(currentLevel, progression = new ChapterProgression()) {
  const log = { entered: [], forgotten: 0 };
  const restart = new StoryRestart({
    progression, currentLevel,
    launcher: { enter: chapter => { log.entered.push(chapter.id); return 'level'; } },
    forget: () => { log.forgotten++; },
  });
  return { restart, log };
}

test('ChapterProgression knows where the story begins', () => {
  assert.equal(new ChapterProgression().first().id, 'ch1');
  assert.equal(new ChapterProgression(new ChapterCatalog()).first(), null);
  const shuffled = new ChapterCatalog().register({ id: 'two', number: 2, level: 'b' }).register({ id: 'one', number: 1, level: 'a' });
  assert.equal(new ChapterProgression(shuffled).first().id, 'one', 'by chapter number, not by the order they were registered in');
});

test('a restart on a later chapter leaves for the first chapter and forgets the run so far', () => {
  for (const level of ['ch2', 'ch3', 'ch3_2f', 'ch3_roof']) {
    const { restart, log } = restartOn(level);
    assert.equal(restart.level, 'ch1');
    assert.equal(restart.leave(), true, level);
    assert.deepEqual(log, { entered: ['ch1'], forgotten: 1 }, level);
  }
});

test('a restart on the first level, or on a level outside the story, stays where it is', () => {
  for (const level of ['ch1', 'mood']) {
    const { restart, log } = restartOn(level);
    assert.equal(restart.level, level);
    assert.equal(restart.leave(), false, level);
    assert.deepEqual(log, { entered: [], forgotten: 0 }, level);
  }
  const { restart, log } = restartOn('ch2', new ChapterProgression(new ChapterCatalog()));
  assert.equal(restart.leave(), false, 'no chapters at all');
  assert.deepEqual(log.entered, []);
});

test('with the real launcher the page goes to chapter one with a ticket and without this visit\'s parameters', () => {
  const issued = [];
  const visited = [];
  const launcher = new ChapterLauncher({
    currentLevel: 'ch3_2f', tickets: { issue: level => { issued.push(level); return true; } }, openings: { urlFor: () => 'opening.html' },
    navigate: url => visited.push(url), search: () => '?level=ch3_2f&play=1&from=ch3&quality=low',
  });
  const restart = new StoryRestart({ progression: new ChapterProgression(), currentLevel: 'ch3_2f', launcher });
  assert.equal(restart.leave(), true);
  assert.deepEqual(issued, ['ch1'], 'the next page opens on the chapter\'s start screen, not the menu');
  assert.deepEqual(visited, ['?level=ch1&play=1&quality=low'], 'no cutscene page in between');
});

function lifecycleWith(leave) {
  const events = new EventBus();
  const built = [];
  const session = { canRestart: false };
  const lifecycle = new GameplayLifecycle(events, entrance => {
    built.push(entrance);
    return { session, dispose() {} };
  }, RESULT_ROUTES, leave);
  return { events, built, session, lifecycle };
}

test('GameplayLifecycle asks before a requested run is built: a way on that leaves the page builds nothing here', () => {
  const asked = [];
  const { events, built, session, lifecycle } = lifecycleWith(entrance => {
    asked.push(entrance);
    return entrance === RunEntrance.RETRY;
  });
  assert.deepEqual(built, [RunEntrance.FIRST]);
  assert.deepEqual(asked, [], 'the first run is not a request');

  events.emit(EVENTS.RESTART_REQUESTED);
  assert.deepEqual(asked, [], 'a run that is still going is not asked about');
  session.canRestart = true;
  events.emit(EVENTS.RESTART_REQUESTED);
  assert.deepEqual(asked, [RunEntrance.RETRY]);
  assert.deepEqual(built, [RunEntrance.FIRST], 'the finished run stays up while the page leaves');
  events.emit(EVENTS.MENU_REQUESTED);
  assert.deepEqual(built, [RunEntrance.FIRST, RunEntrance.MENU], 'the way back to the menu still builds a run here');

  assert.equal(lifecycle.enter(RunEntrance.RETRY), null);
  assert.equal(lifecycle.restart(RunEntrance.RETRY), session, 'restart() itself (debug) never leaves');
  lifecycle.dispose();
  assert.equal(lifecycle.enter(RunEntrance.MENU), null, 'nothing after dispose');
});

test('the pause menu\'s 「重新開始」 goes the same way', () => {
  const { events, built, lifecycle } = lifecycleWith(entrance => entrance === RunEntrance.RETRY);
  new PauseExits(events, lifecycle);
  events.emit(EVENTS.PAUSE_RESTART_REQUESTED);
  assert.deepEqual(built, [RunEntrance.FIRST], 'leaving for chapter one, the run here is left alone');
  events.emit(EVENTS.PAUSE_MENU_REQUESTED);
  assert.deepEqual(built, [RunEntrance.FIRST, RunEntrance.MENU]);
});
