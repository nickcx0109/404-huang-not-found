import test from 'node:test';
import assert from 'node:assert/strict';
import { BeatWatch } from '../web/js/ui/hud/logic/BeatWatch.js';
import { StoryBeat } from '../web/js/ui/hud/logic/StoryBeat.js';

const ids = beats => beats.map(beat => beat.id);
const access = (keycard, open, state = 'playing') => ({ state, access: { keycard, open }, gauge: null });
const boss = (phase, state = 'playing') => ({ state, access: null, gauge: phase === null ? null : { phase } });

test('BeatWatch.register rejects non-beats and duplicates and returns itself', () => {
  const watch = new BeatWatch();
  const beat = new StoryBeat({ id: 'a', line: 'x', read: () => 1 });
  assert.throws(() => watch.register({ id: 'a' }), TypeError);
  assert.equal(watch.register(beat), watch);
  assert.throws(() => watch.register(new StoryBeat({ id: 'a', line: 'y', read: () => 1 })), /already registered/);
  assert.deepEqual(watch.beats, [beat]);
});

test('BeatWatch.standard knows the three chapter 3 beats', () => {
  const beats = BeatWatch.standard().beats;
  assert.deepEqual(ids(beats), ['keycard', 'lift', 'bossPhase']);
  assert.deepEqual(beats.map(beat => beat.line), ['card.keycard', 'card.liftOpen', 'card.bossPhase']);
});

test('the first value only seeds: a carried card or a late join fires nothing', () => {
  const watch = BeatWatch.standard();
  assert.deepEqual(ids(watch.read(access(true, true))), []);
  assert.deepEqual(ids(watch.read(access(true, true))), []);
});

test('card and lift rising together fire once, in order', () => {
  const watch = BeatWatch.standard();
  watch.read(access(false, false));
  assert.deepEqual(ids(watch.read(access(true, true))), ['keycard', 'lift']);
  assert.deepEqual(ids(watch.read(access(true, true))), []);
});

test('outside a run it neither fires nor seeds', () => {
  const watch = BeatWatch.standard();
  for (const state of ['lobby', 'game-over', 'victory']) assert.deepEqual(ids(watch.read(access(false, false, state))), []);
  assert.deepEqual(ids(watch.read(access(true, true))), [], 'the lobby read did not seed');
});

test('an unknown value keeps the previous one', () => {
  const watch = BeatWatch.standard();
  watch.read(access(true, true));
  watch.read({ state: 'playing', access: null, gauge: null });
  assert.deepEqual(ids(watch.read(access(true, true))), []);
});

test('the boss phase fires on the rise, not on spawn, and again after a restart', () => {
  const watch = BeatWatch.standard();
  assert.deepEqual(ids(watch.read(boss(null))), []);
  assert.deepEqual(ids(watch.read(boss(1))), []);
  assert.deepEqual(ids(watch.read(boss(2))), ['bossPhase']);
  assert.deepEqual(ids(watch.read(boss(null))), []);
  assert.deepEqual(ids(watch.read(boss(1))), []);
  assert.deepEqual(ids(watch.read(boss(2))), ['bossPhase']);
});

test('first seen phase 2 (joined mid-fight) fires nothing', () => {
  const watch = BeatWatch.standard();
  assert.deepEqual(ids(watch.read(boss(2))), []);
});

test('a card that drops and rises again fires on the second rise', () => {
  const watch = BeatWatch.standard();
  watch.read(access(false, false));
  assert.deepEqual(ids(watch.read(access(true, false))), ['keycard']);
  assert.deepEqual(ids(watch.read(access(false, false))), []);
  assert.deepEqual(ids(watch.read(access(true, false))), ['keycard']);
});

test('the result is emptied on each call', () => {
  const watch = BeatWatch.standard();
  watch.read(access(false, false));
  assert.equal(watch.read(access(true, false)).length, 1);
  assert.equal(watch.read(access(true, false)).length, 0);
});
