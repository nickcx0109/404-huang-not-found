import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { CutsceneHold } from '../web/js/game/story/CutsceneHold.js';
import { StoryCue } from '../web/js/game/story/StoryCue.js';
import { StoryCues } from '../web/js/game/story/StoryCues.js';

/** A cutscene player that finishes only when the test says so. */
function fakePlayer() {
  const played = [];
  const finish = [];
  const player = id => new Promise(resolve => { played.push(id); finish.push(resolve); });
  return { player, played, end: how => finish.shift()(how) };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test('CutsceneHold is held from the call until the task settles', async () => {
  const hold = new CutsceneHold();
  assert.equal(hold.active, false);
  let end;
  const done = hold.run(() => new Promise(resolve => { end = resolve; }));
  assert.equal(hold.active, true, 'held at once, before anything is awaited');
  end('ended');
  assert.equal(await done, 'ended');
  assert.equal(hold.active, false);
});

test('CutsceneHold counts overlapping runs and survives a task that throws', async () => {
  const hold = new CutsceneHold();
  const warn = console.warn;
  console.warn = () => {};
  try {
    let end;
    const first = hold.run(() => new Promise(resolve => { end = resolve; }));
    assert.equal(await hold.run(async () => { throw new Error('broken'); }), 'error');
    assert.equal(hold.active, true, 'the first one still plays');
    end('ended');
    await first;
    assert.equal(hold.active, false);
  } finally {
    console.warn = warn;
  }
});

test('the boss cutscene plays when the boss appears and holds the game until it is over', async () => {
  const events = new EventBus();
  const { player, played, end } = fakePlayer();
  const released = [];
  const cues = new StoryCues({ events, player, finale: () => true, release: () => released.push(played.length) });
  events.emit(EVENTS.BOSS_APPEARED, { id: 'boss-1' });
  assert.deepEqual(played, ['boss']);
  assert.deepEqual(released, [0], 'the mouse is given back before the cutscene starts');
  assert.equal(cues.holding, true);
  end('ended');
  await settle();
  assert.equal(cues.holding, false, 'the fight goes on afterwards');
  cues.dispose();
});

test('a cutscene plays once: a restart that meets the same event stays quiet', async () => {
  const events = new EventBus();
  const { player, played, end } = fakePlayer();
  const cues = new StoryCues({ events, player, finale: () => true });
  events.emit(EVENTS.BOSS_APPEARED, { id: 'boss-1' });
  end('skipped');
  await settle();
  events.emit(EVENTS.BOSS_APPEARED, { id: 'boss-2' });
  assert.deepEqual(played, ['boss']);
  assert.equal(cues.holding, false);
  assert.equal(cues.cues[0].played, true);
  cues.dispose();
});

test('the ending plays on a victory that finishes the story, and not on another one', async () => {
  const events = new EventBus();
  const { player, played, end } = fakePlayer();
  let finale = false;
  const cues = new StoryCues({ events, player, finale: () => finale });
  events.emit(EVENTS.VICTORY, { wave: 1, kills: 0 });
  assert.deepEqual(played, [], 'a chapter that leads on has no ending');
  finale = true;
  events.emit(EVENTS.VICTORY, { wave: 1, kills: 0 });
  assert.deepEqual(played, ['ending']);
  assert.equal(cues.holding, true, 'no restart while it plays');
  end('ended');
  await settle();
  assert.equal(cues.holding, false);
  cues.dispose();
});

test('a cutscene that cannot be played does not keep the game held', async () => {
  const events = new EventBus();
  const warn = console.warn;
  console.warn = () => {};
  try {
    const cue = new StoryCue({ events, event: EVENTS.BOSS_APPEARED, cutscene: 'boss', hold: new CutsceneHold(),
      player: async () => { throw new Error('no script'); } });
    assert.equal(await cue.fire({}), 'error');
    assert.equal(cue.hold.active, false);
  } finally {
    console.warn = warn;
  }
});

test('dispose stops listening', () => {
  const events = new EventBus();
  const { player, played } = fakePlayer();
  const cues = new StoryCues({ events, player, finale: () => true });
  cues.dispose();
  events.emit(EVENTS.BOSS_APPEARED, { id: 'boss-1' });
  events.emit(EVENTS.VICTORY, {});
  assert.deepEqual(played, []);
});
