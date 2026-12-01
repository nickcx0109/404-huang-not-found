import test from 'node:test';
import assert from 'node:assert/strict';
import { Stamina, STAMINA } from '../web/js/player/Stamina.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b);

/** Sprints until the bar is dry, with no rest time counted afterwards. */
function runDry(stamina) {
  stamina.update(STAMINA.drainSeconds + 1, true);
}

function run(stamina, seconds, sprinting, step = 1 / 60) {
  for (let t = 0; t < seconds - 1e-9; t += step) stamina.update(step, sprinting);
}

test('Stamina starts full and may sprint', () => {
  const s = new Stamina();
  assert.equal(s.ratio, 1);
  assert.equal(s.full, true);
  assert.equal(s.canSprint, true);
  assert.equal(s.exhausted, false);
});

test('sprinting drains a full bar in drainSeconds, then locks sprinting', () => {
  const s = new Stamina();
  run(s, STAMINA.drainSeconds - 0.1, true);
  assert.equal(s.canSprint, true);
  assert.ok(s.ratio > 0 && s.ratio < 0.05);
  run(s, 0.2, true);
  assert.equal(s.ratio, 0);
  assert.equal(s.exhausted, true);
  assert.equal(s.canSprint, false);
});

test('the shipped numbers: drain 4-5 s, refill 3-4 s', () => {
  assert.ok(STAMINA.drainSeconds >= 4 && STAMINA.drainSeconds <= 5);
  assert.ok(STAMINA.regenSeconds >= 3 && STAMINA.regenSeconds <= 4);
  assert.equal(STAMINA.regenDelay, 1);
  assert.equal(STAMINA.resumeAt, 0.3);
});

test('update reports the step in which the bar ran dry, once', () => {
  const s = new Stamina();
  let dry = 0;
  for (let i = 0; i < 60 * 6; i++) if (s.update(1 / 60, true)) dry++;
  assert.equal(dry, 1);
});

test('the refill waits regenDelay, then fills from empty in regenSeconds', () => {
  const s = new Stamina();
  runDry(s);
  assert.equal(s.ratio, 0);
  run(s, STAMINA.regenDelay - 0.05, false);
  assert.equal(s.ratio, 0, 'still waiting');
  run(s, 0.1, false);
  assert.ok(s.ratio > 0, 'started');
  run(s, STAMINA.regenSeconds + 0.1, false);
  assert.equal(s.ratio, 1);
  assert.equal(s.full, true);
});

test('a long frame only refills the time past the delay', () => {
  const s = new Stamina();
  runDry(s);
  s.update(1.5, false);
  near(s.ratio, 0.5 / STAMINA.regenSeconds, 1e-9);
});

test('a run-dry player may sprint again only from resumeAt upward', () => {
  const s = new Stamina();
  runDry(s);
  assert.equal(s.exhausted, true);
  run(s, STAMINA.regenDelay + 0.2, false);
  assert.ok(s.ratio > 0 && s.ratio < STAMINA.resumeAt);
  assert.equal(s.canSprint, false, 'a little stamina is not enough after running dry');
  run(s, 3, false);
  assert.equal(s.exhausted, false);
  assert.equal(s.canSprint, true);
  assert.ok(s.ratio >= STAMINA.resumeAt);
});

test('holding sprint while locked does not drain or delay the refill', () => {
  const s = new Stamina();
  runDry(s);
  run(s, STAMINA.regenDelay + 0.5, true); // keeps asking, may not
  assert.ok(s.ratio > 0, 'refilled although sprint was held');
  assert.equal(s.canSprint, false);
});

test('a bar that is low but not run dry may still sprint', () => {
  const s = new Stamina();
  run(s, 4.0, true);
  assert.equal(s.exhausted, false);
  assert.equal(s.canSprint, true);
  assert.ok(s.ratio < 0.2 && s.low);
});

test('a jump costs a share and restarts the refill delay', () => {
  const s = new Stamina();
  assert.equal(s.spendJump(), false);
  near(s.ratio, 1 - STAMINA.jumpCost);
  run(s, STAMINA.regenDelay - 0.05, false);
  near(s.ratio, 1 - STAMINA.jumpCost);
  s.spendJump();
  run(s, STAMINA.regenDelay - 0.05, false);
  near(s.ratio, 1 - 2 * STAMINA.jumpCost, 1e-6);
});

test('jumping the last of the bar away locks sprinting', () => {
  const s = new Stamina({ ...STAMINA, jumpCost: 0.6 });
  s.spendJump();
  assert.equal(s.spendJump(), true);
  assert.equal(s.ratio, 0);
  assert.equal(s.canSprint, false);
});

test('resting at full stays full, and a long frame never overshoots', () => {
  const s = new Stamina();
  s.update(5, false);
  assert.equal(s.ratio, 1);
  run(s, 2, true);
  s.update(30, false);
  assert.equal(s.ratio, 1);
});

test('one huge frame while sprinting runs the bar dry exactly once', () => {
  const s = new Stamina();
  assert.equal(s.update(10, true), true);
  assert.equal(s.ratio, 0);
  assert.equal(s.exhausted, true);
});

test('grace holds extra sprint time above a full bar', () => {
  const s = new Stamina(STAMINA, { grace: 0.5 });
  assert.equal(s.ratio, 1);
  run(s, STAMINA.drainSeconds + 0.4, true);
  assert.equal(s.canSprint, true, 'still sprinting 0.4 s after a normal bar would be dry');
  run(s, 0.2, true);
  assert.equal(s.canSprint, false);
});

test('invalid settings are rejected; reset refills', () => {
  assert.throws(() => new Stamina({ ...STAMINA, drainSeconds: 0 }), RangeError);
  assert.throws(() => new Stamina({ ...STAMINA, resumeAt: 0 }), RangeError);
  assert.throws(() => new Stamina(STAMINA, { grace: -1 }), RangeError);
  const s = new Stamina();
  runDry(s);
  s.reset();
  assert.equal(s.ratio, 1);
  assert.equal(s.canSprint, true);
});
