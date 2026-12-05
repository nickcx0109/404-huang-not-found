import test from 'node:test';
import assert from 'node:assert/strict';
import { SkillProfile } from '../web/js/bots/SkillProfile.js';
import { seededRandom } from '../tools/sim/seededRandom.mjs';

test('SkillProfile has the three levels, each faster and steadier than the one before', () => {
  assert.deepEqual(SkillProfile.names(), ['novice', 'normal', 'expert']);
  const [novice, normal, expert] = SkillProfile.names().map(name => SkillProfile.get(name));
  assert.equal(normal.reactionSeconds, 0.25);
  assert.ok(novice.reactionSeconds > normal.reactionSeconds && normal.reactionSeconds > expert.reactionSeconds);
  assert.ok(novice.aimSigma(20) > normal.aimSigma(20) && normal.aimSigma(20) > expert.aimSigma(20));
  assert.ok(novice.turnRate < normal.turnRate && normal.turnRate < expert.turnRate);
  assert.throws(() => SkillProfile.get('godlike'), RangeError);
});

test('SkillProfile.reactionDelay stays within the base time plus or minus the jitter', () => {
  const normal = SkillProfile.get('normal');
  const random = seededRandom(7);
  for (let i = 0; i < 500; i++) {
    const delay = normal.reactionDelay(random);
    assert.ok(delay >= 0.25 - 0.06 - 1e-9 && delay <= 0.25 + 0.06 + 1e-9, `delay ${delay}`);
  }
  assert.equal(normal.reactionDelay(() => 0.5), 0.25);
  assert.equal(normal.reactionDelay(() => 0.5, true), 0.25 * normal.alertReaction, 'faster while already fighting');
});

test('SkillProfile aim error grows with distance and while moving, and never passes three sigma', () => {
  const normal = SkillProfile.get('normal');
  assert.ok(normal.aimSigma(30) > normal.aimSigma(5));
  assert.ok(normal.aimSigma(10, true) > normal.aimSigma(10, false));
  const random = seededRandom(3);
  for (const distance of [2, 10, 30]) {
    const limit = 3 * normal.aimSigma(distance);
    let sum = 0;
    for (let i = 0; i < 400; i++) {
      const error = normal.sampleAimError(random, distance);
      assert.ok(Math.abs(error.yaw) <= limit + 1e-12 && Math.abs(error.pitch) <= limit + 1e-12);
      sum += Math.abs(error.yaw);
    }
    // The mean absolute value of a normal distribution is about 0.8 sigma.
    const mean = sum / 400;
    assert.ok(mean > 0.5 * normal.aimSigma(distance) && mean < 1.1 * normal.aimSigma(distance), `mean ${mean}`);
  }
});

test('SkillProfile.with makes a tuned copy and rejects bad numbers', () => {
  const normal = SkillProfile.get('normal');
  const slow = normal.with({ reactionSeconds: 0.4 }, 'slow');
  assert.equal(slow.reactionSeconds, 0.4);
  assert.equal(slow.turnRate, normal.turnRate);
  assert.equal(normal.reactionSeconds, 0.25, 'the preset is unchanged');
  assert.throws(() => normal.with({ aimBase: -1 }), RangeError);
  assert.throws(() => normal.with({ backpedal: 'yes' }), RangeError);
});
