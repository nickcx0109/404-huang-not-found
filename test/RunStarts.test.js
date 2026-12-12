import test from 'node:test';
import assert from 'node:assert/strict';
import { RunStart, ChapterStart, RetryStart, RunStarts } from '../web/js/play/RunStarts.js';
import { RunEntrance } from '../web/js/game/GameplayLifecycle.js';

const fakeApp = () => {
  const app = { locks: 0, player: { requestLock: () => { app.locks++; } } };
  return app;
};

test('a RunStart builds its start screen, or none for the main menu', () => {
  const doc = {};
  const screen = { name: 'chapter start' };
  assert.equal(new RunStart(given => (given === doc ? screen : null)).lobbyScreen(doc), screen);
  assert.equal(new RunStart().lobbyScreen(doc), null, 'no screen: the run shows the main menu');
  const app = fakeApp();
  new RunStart(() => screen).opened(app);
  assert.equal(app.locks, 0, 'a first run waits for the player to click');
});

test('a retry asks for the mouse as soon as it is built, so the level begins at once', () => {
  const app = fakeApp();
  const retry = new RetryStart(() => ({ name: 'ch1 start' }));
  assert.ok(retry instanceof RunStart);
  assert.deepEqual(retry.lobbyScreen({}), { name: 'ch1 start' }, 'its screen is the fallback when the browser wants a click');
  retry.opened(app);
  assert.equal(app.locks, 1);
});

test('RunStarts picks the start by entrance; an unknown one gets the menu', () => {
  const first = new RunStart(() => 'first');
  const menu = new RunStart();
  const retry = new RetryStart(() => 'retry');
  const starts = new RunStarts()
    .register(RunEntrance.FIRST, first)
    .register(RunEntrance.MENU, menu)
    .register(RunEntrance.RETRY, retry);
  assert.equal(starts.for(RunEntrance.FIRST), first);
  assert.equal(starts.for(RunEntrance.RETRY), retry);
  assert.equal(starts.for(RunEntrance.MENU), menu);
  assert.equal(starts.for('someday'), menu);
  const empty = new RunStarts().for(RunEntrance.RETRY);
  assert.ok(empty instanceof RunStart);
  assert.equal(empty.lobbyScreen({}), null, 'with nothing registered every run starts at the menu');
});

test('only a run that opens on the main menu plays the menu music; a chapter on screen plays its own (B51)', () => {
  assert.equal(new RunStart().menuMusic, true);
  assert.equal(new ChapterStart(null, { target: null }).menuMusic, false);
  assert.equal(new RetryStart(null, { target: null }).menuMusic, false);
});
