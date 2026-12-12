import assert from 'node:assert/strict';
import test from 'node:test';
import { MouseSpikeFilter } from '../web/js/player/MouseSpikeFilter.js';

/** Feeds `[dtMs, dx]` pairs (dy = 0); returns the accepted share of the motion, released candidates included. */
function applied(samples) {
  const filter = new MouseSpikeFilter();
  let time = 0;
  let total = 0;
  let got = 0;
  for (const [dt, dx] of samples) {
    time += dt;
    total += Math.abs(dx);
    if (filter.accept(dx, 0, time)) got += Math.abs(dx + filter.released.dx);
  }
  return got / total;
}

const rep = (n, dt, dx) => Array.from({ length: n }, () => [dt, dx]);

/** Runs `[dtMs, dx]` pairs and returns every accept result. */
function run(samples, filter = new MouseSpikeFilter(), start = 0) {
  let time = start;
  return samples.map(([dt, dx]) => {
    time += dt;
    return filter.accept(dx, 0, time);
  });
}

test('normal movement is accepted from the first sample, including a quick flick', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(240, -180, 0), true);
  assert.equal(filter.accept(6, -4, 4), true);
  assert.equal(filter.accept(-239, 240, 250), true);
});

test('non-finite and absurd samples are rejected and leave no candidate', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(NaN, 0, 0), false);
  assert.equal(filter.accept(0, Infinity, 1), false);
  assert.equal(filter.accept(20001, 0, 2), false);
  assert.equal(filter.accept(25000, 0, 3), false);
  assert.equal(filter.accept(900, 0, 4), false);
});

test('an isolated +900 inside slow motion is rejected alone and releases nothing', () => {
  const filter = new MouseSpikeFilter();
  const slow = run(rep(10, 16, 20), filter);
  assert.ok(slow.every(Boolean));
  assert.equal(filter.accept(900, 0, 200), false);
  assert.equal(filter.accept(20, 0, 216), true);
  assert.deepEqual(filter.released, { dx: 0, dy: 0 });
  assert.equal(filter.accept(20, 0, 232), true);
});

test('a +900 then -900 warp pair is rejected both ways and releases nothing', () => {
  const filter = new MouseSpikeFilter();
  run(rep(10, 16, 20), filter);
  assert.equal(filter.accept(900, 0, 200), false);
  assert.equal(filter.accept(-900, 0, 216), false);
  assert.deepEqual(filter.released, { dx: 0, dy: 0 });
});

test('a normal sample between two large ones clears the candidate', () => {
  const filter = new MouseSpikeFilter();
  run(rep(10, 16, 20), filter);
  assert.equal(filter.accept(900, 0, 200), false);
  assert.equal(filter.accept(20, 0, 216), true);
  assert.equal(filter.accept(900, 0, 232), false);
});

test('a ramp 100, 300, 700, 800 x5 is all accepted', () => {
  const results = run([[16, 100], [16, 300], [16, 700], ...rep(5, 16, 800)]);
  assert.ok(results.every(Boolean));
});

test('from stillness the first large sample is lost and the rest are kept', () => {
  assert.deepEqual(run(rep(6, 16, 800)), [false, true, true, true, true, true]);
});

test('a flick from stillness 1500, 600, 600 applies all of its motion', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(1500, 0, 16), false);
  assert.equal(filter.accept(600, 0, 32), true);
  assert.deepEqual(filter.released, { dx: 1500, dy: 0 });
  assert.equal(filter.accept(600, 0, 48), true);
  assert.deepEqual(filter.released, { dx: 0, dy: 0 });
  assert.equal(applied([[16, 1500], [16, 600], [16, 600]]), 1);
});

test('released is zero on ordinary accepted samples and after reset', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(10, -5, 0), true);
  assert.deepEqual(filter.released, { dx: 0, dy: 0 });
  filter.accept(1500, 0, 16);
  filter.accept(600, 0, 32);
  assert.equal(filter.released.dx, 1500);
  filter.reset();
  assert.deepEqual(filter.released, { dx: 0, dy: 0 });
});

test('shaking: a reversal after fast motion is accepted', () => {
  const filter = new MouseSpikeFilter();
  assert.ok(run([[16, 100], [16, 300], [16, 400]], filter).every(Boolean));
  assert.equal(filter.accept(-400, 0, 64), true);
});

test('support is per axis: x support does not carry to y', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(100, 10, 0), true);
  assert.equal(filter.accept(300, 10, 16), true);
  assert.equal(filter.accept(400, 10, 32), true);
  assert.equal(filter.accept(400, 300, 48), false);
});

test('a 30 fps stream 100, 200, 300 x10 is all accepted', () => {
  assert.ok(run([[33, 100], [33, 200], ...rep(10, 33, 300)]).every(Boolean));
});

test('a frame hitch does not drop a slightly larger sample', () => {
  const filter = new MouseSpikeFilter();
  assert.ok(run([[16, 100], [16, 300], ...rep(5, 16, 300)], filter).every(Boolean));
  assert.equal(filter.accept(750, 0, 16 * 7 + 40), true);
});

test('a ramp-down 800 x3 then 300 x15 keeps all samples', () => {
  assert.ok(run([...rep(3, 16, 800), ...rep(15, 16, 300)]).slice(1).every(Boolean));
  assert.ok(run([[16, 100], [16, 300], ...rep(3, 16, 800), ...rep(15, 16, 300)]).every(Boolean));
});

test('support expires after 150 ms; the next same-sign sample then counts as sustained', () => {
  const filter = new MouseSpikeFilter();
  assert.ok(run([[16, 100], [16, 200], [16, 300]], filter).every(Boolean));
  assert.equal(filter.accept(700, 0, 48 + 151), false);
  assert.equal(filter.accept(700, 0, 48 + 167), true);
});

test('reset clears the history', () => {
  const filter = new MouseSpikeFilter();
  assert.ok(run([[16, 100], [16, 200], ...rep(5, 16, 300)], filter).every(Boolean));
  filter.reset();
  assert.equal(filter.accept(300, 0, 200), false);
  assert.equal(filter.accept(300, 0, 216), true);
});

test('real fast motion keeps at least 95% of its counts', () => {
  assert.ok(applied([[16, 80], [16, 200], ...rep(20, 16, 300), [40, 300], ...rep(40, 16, 300)]) >= 0.95);
  assert.ok(applied([[16, 100], [16, 300], [16, 700], ...rep(30, 16, 800)]) >= 0.95);
  const shake = Array.from({ length: 60 }, (_, i) => [i === 0 ? 300 : 16, (Math.floor(i / 6) % 2 ? -1 : 1) * 400]);
  assert.ok(applied(shake) >= 0.95);
  assert.ok(applied([[33, 100], [33, 200], ...rep(40, 33, 300)]) >= 0.95);
  assert.ok(applied([[300, 800], ...rep(30, 16, 800)]) >= 0.95);
});
