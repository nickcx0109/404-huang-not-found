import test from 'node:test';
import assert from 'node:assert/strict';
import { TeammateBenchLoad } from '../web/js/perf/TeammateBenchLoad.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';

const ch2 = levelFileLoader()('ch2');
let tick = 0;
const fakeClock = () => (tick += 0.5);

function load(t, options = {}) {
  const bench = new TeammateBenchLoad({ level: ch2, count: 2, clock: fakeClock, ...options });
  t.after(() => bench.dispose());
  return bench;
}

test('a hidden session with two AI is stepped by update and every BotSquad step is timed', t => {
  const bench = load(t);
  const start = { x: bench.person.x, z: bench.person.z };
  for (let i = 0; i < 120; i++) bench.update(1 / 60);
  const summary = bench.summary();
  assert.equal(summary.count, 2);
  assert.ok(Math.abs(summary.steps - 60) <= 2, `steps ${summary.steps}`);
  for (const key of ['meanMs', 'p50Ms', 'p95Ms', 'maxMs']) assert.ok(Number.isFinite(summary[key]), key);
  assert.ok(summary.p50Ms <= summary.p95Ms && summary.p95Ms <= summary.maxMs);
  assert.notDeepEqual({ x: bench.person.x, z: bench.person.z }, start, 'the person walks');
  assert.equal(bench.session.context.players.length, 3);
});

test('startSampling forgets the warm-up', t => {
  const bench = load(t);
  for (let i = 0; i < 30; i++) bench.update(1 / 30);
  assert.ok(bench.summary().steps > 0);
  bench.startSampling();
  assert.equal(bench.summary().steps, 0);
  bench.update(1 / 30);
  assert.equal(bench.summary().steps, 1);
});

test('the same seed makes the same moves', t => {
  const run = () => {
    const bench = new TeammateBenchLoad({ level: ch2, count: 2, seed: 3, clock: fakeClock });
    for (let i = 0; i < 180; i++) bench.update(1 / 30);
    const at = bench.squad.poseOf('p2');
    const result = [at.x, at.z];
    bench.dispose();
    return result;
  };
  assert.deepEqual(run(), run());
});

test('only 1 or 2 AI', () => {
  for (const count of [0, 3, 1.5, NaN]) {
    assert.throws(() => new TeammateBenchLoad({ level: ch2, count }), RangeError, String(count));
  }
});

test('the person cannot be hurt', t => {
  const bench = load(t);
  assert.ok(bench.session.context.players[0].damageable.health >= 1e9);
});
