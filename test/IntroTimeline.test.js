import test from 'node:test';
import assert from 'node:assert/strict';
import { IntroTimeline, INTRO_PHASES, INTRO_PHASES_STILL, INTRO_MAX_SECONDS } from '../web/js/ui/hud/logic/IntroTimeline.js';
import { SignFlicker } from '../web/js/ui/hud/logic/SignFlicker.js';

test('the title sequence runs black, static, sign, name and stays under ten seconds', () => {
  const timeline = new IntroTimeline();
  assert.deepEqual(timeline.phases.map(phase => phase.id), ['black', 'noise', 'sign', 'title']);
  assert.ok(timeline.duration <= INTRO_MAX_SECONDS, 'M5: it moves on by itself within 10 s');
  assert.equal(timeline.duration, INTRO_PHASES.reduce((sum, phase) => sum + phase.seconds, 0));
  assert.deepEqual(timeline.at(0), { phase: 'black', index: 0, progress: 0, done: false });
  assert.equal(timeline.at(0.7).phase, 'noise', 'a phase ends where the next begins');
  const sign = timeline.at(2.5 + 1.6);
  assert.equal(sign.phase, 'sign');
  assert.ok(Math.abs(sign.progress - 0.5) < 1e-9);
  assert.equal(timeline.at(timeline.duration - 0.01).phase, 'title');
  assert.deepEqual(timeline.at(timeline.duration), { phase: 'title', index: 3, progress: 1, done: true });
  assert.equal(timeline.at(99).done, true);
  assert.equal(timeline.at(-5).phase, 'black');
  assert.equal(timeline.at(NaN).phase, 'black');
});

test('a timeline refuses to be empty, to stand still or to run past the limit', () => {
  assert.throws(() => new IntroTimeline([]), RangeError);
  assert.throws(() => new IntroTimeline([{ id: 'a', seconds: 0 }]), RangeError);
  assert.throws(() => new IntroTimeline([{ id: 'a', seconds: 6 }, { id: 'b', seconds: 4.5 }]), /limit is 10 s/);
  assert.equal(new IntroTimeline([{ id: 'a', seconds: 10 }]).duration, 10);
  const still = IntroTimeline.forMotion(true);
  assert.deepEqual(still.phases.map(phase => phase.id), INTRO_PHASES_STILL.map(phase => phase.id), 'less motion: the name alone');
  assert.equal(IntroTimeline.forMotion(false).phases.length, INTRO_PHASES.length);
});

test('the sign starts dark, stutters and ends fully lit', () => {
  const flicker = new SignFlicker();
  assert.equal(flicker.levelAt(0), 0);
  assert.equal(flicker.levelAt(0.06), 0.9, 'a first strike');
  assert.equal(flicker.levelAt(0.1), 0, 'and out again');
  assert.equal(flicker.levelAt(0.5), 1);
  assert.equal(flicker.levelAt(1), 1);
  assert.equal(flicker.levelAt(NaN), 0);
  const levels = SignFlicker.STRIKE.map(([, level]) => level);
  assert.ok(levels.every(level => level >= 0 && level <= 1));
  assert.ok(levels.filter(level => level === 0).length >= 3, 'it fails a few times before it holds');
  assert.equal(new SignFlicker([[0, 0.2], [0.5, 0.8]]).levelAt(0.7), 0.8);
});
