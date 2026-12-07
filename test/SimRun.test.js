import test from 'node:test';
import assert from 'node:assert/strict';
import { runOnce } from '../tools/sim/SimRun.mjs';
import { summarize, formatSummary } from '../tools/sim/SimSummary.mjs';
import { SEGMENTS, segmentOf } from '../tools/sim/SimRecorder.mjs';
import { seededRandom } from '../tools/sim/seededRandom.mjs';

const FIELDS = [
  'level', 'seed', 'skill', 'players', 'outcome', 'seconds', 'clearSeconds', 'progress', 'deaths', 'deathEvents',
  'damageTaken', 'healthCurve', 'reachedAt', 'segmentSeconds', 'damageBySegment', 'worstSegment', 'kills',
  'shotsFired', 'roundsUsed', 'reloads', 'healsUsed', 'healed', 'ammoRefills', 'pickups', 'behaviourSeconds',
  'stuck', 'wallMs',
];

test('a short headless ch1 run fills every field of the record', () => {
  const savedRandom = Math.random;
  const run = runOnce({ level: 'ch1', seed: 3, skill: 'normal', players: 1, maxSeconds: 8 });
  assert.equal(Math.random, savedRandom, 'Math.random is put back');
  for (const field of FIELDS) assert.ok(field in run, `missing ${field}`);
  assert.equal(run.outcome, 'timeout');
  assert.equal(run.clearSeconds, null);
  assert.ok(run.seconds >= 7.9 && run.seconds <= 8.1, `seconds ${run.seconds}`);
  assert.equal(run.healthCurve.p1.length, 9, 'one health sample a second per player, from t = 0');
  assert.equal(run.healthCurve.p1[0], 100);
  assert.equal(run.segmentSeconds.length, SEGMENTS);
  assert.equal(run.damageBySegment.length, SEGMENTS);
  assert.ok(run.progress > 0, 'the bot walked along the road');
  assert.ok(run.behaviourSeconds.advance > 0);
});

test('the same seed replays the same run', () => {
  const a = runOnce({ level: 'ch1', seed: 5, skill: 'expert', maxSeconds: 6 });
  const b = runOnce({ level: 'ch1', seed: 5, skill: 'expert', maxSeconds: 6 });
  const { wallMs: _a, ...restA } = a;
  const { wallMs: _b, ...restB } = b;
  assert.deepEqual(restA, restB);
});

test('summarize turns runs into the terminal summary', () => {
  const runs = [1, 2].map(seed => runOnce({ level: 'ch1', seed, maxSeconds: 4 }));
  const summary = summarize(runs);
  assert.equal(summary.runs, 2);
  assert.equal(summary.clearRate, 0);
  assert.equal(summary.meanSegmentSeconds.length, SEGMENTS);
  const text = formatSummary(summary);
  assert.match(text, /clear/i);
});

test('segmentOf puts a route share into one of ten tenths', () => {
  assert.equal(segmentOf(0), 0);
  assert.equal(segmentOf(0.55), 5);
  assert.equal(segmentOf(1), 9);
});

test('seededRandom repeats for a seed and stays in [0, 1)', () => {
  const a = seededRandom(9);
  const b = seededRandom(9);
  for (let i = 0; i < 100; i++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('a headless run with AI teammates records how they followed and what they did', () => {
  const run = runOnce({ level: 'ch1', seed: 3, players: 1, teammates: 2, maxSeconds: 8 });
  assert.equal(run.teammates, 2);
  assert.ok(run.teammateBehaviourSeconds.follow > 0, 'the AI followed the simulated player');
  assert.ok(Number.isFinite(run.teammateDistance), `distance ${run.teammateDistance}`);
  assert.equal(run.teammateRevives, 0);
  assert.equal(run.players, 1, 'the team numbers are about the simulated players');
  assert.deepEqual([run.fuelBlasts, run.aiFuelBlasts], [0, 0], 'no fuel barrels in chapter 1');
});

test('the same seed with teammates replays the same run', () => {
  const a = runOnce({ level: 'ch1', seed: 4, teammates: 2, maxSeconds: 8 });
  const b = runOnce({ level: 'ch1', seed: 4, teammates: 2, maxSeconds: 8 });
  const { wallMs: _a, ...restA } = a;
  const { wallMs: _b, ...restB } = b;
  assert.deepEqual(restA, restB);
});

test('players plus teammates may not exceed three seats', () => {
  assert.throws(() => runOnce({ level: 'ch1', players: 2, teammates: 2, maxSeconds: 1 }), RangeError);
  assert.throws(() => runOnce({ level: 'ch1', players: 1, teammates: -1, maxSeconds: 1 }), RangeError);
});

test('without teammates the record says so and has no AI numbers', () => {
  const run = runOnce({ level: 'ch1', seed: 3, maxSeconds: 4 });
  assert.equal(run.teammates, 0);
  assert.deepEqual(run.teammateBehaviourSeconds, {});
  assert.equal(run.teammateDistance, null);
});
