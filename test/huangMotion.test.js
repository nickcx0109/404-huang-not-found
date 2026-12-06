import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroMotion } from '../web/js/play/heroMotion.js';
import { HuangMotion, HUANG_ARMS, huangStand, huangWave } from '../web/js/play/huangMotion.js';

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, (message || '') + ' expected ' + expected + ', got ' + actual);

test('huangStand lies still for the first fifth, then rises smoothly to 1', () => {
  assert.equal(huangStand(0), 0);
  assert.equal(huangStand(0.2), 0);
  assert.equal(huangStand(1), 1);
  let before = 0;
  for (let rise = 0; rise <= 1.0001; rise += 0.05) {
    const value = huangStand(rise);
    assert.ok(value >= before - 1e-12, 'non-decreasing at ' + rise);
    before = value;
  }
});

test('huangWave is one bump inside the lie share', () => {
  assert.equal(huangWave(0), 0);
  near(huangWave(0.1), 1);
  near(huangWave(0.2), 0);
  assert.equal(huangWave(0.5), 0);
  assert.equal(huangWave(1), 0);
});

test('lying: face down, hips on the ground, arms forward like a downed hero', () => {
  const motion = new HuangMotion();
  const pose = motion.update(0.1, { x: 0, z: 0, rise: 0 });
  assert.equal(pose.fallAngle, Math.PI / 2);
  near(pose.hipHeight, 0.14);
  assert.equal(pose.leftLeg, 0);
  assert.equal(pose.rightLeg, 0);
  near(pose.leftArm, 0.28);
  near(pose.rightArm, 0.38);
});

test('he lifts the right arm once while lying', () => {
  const motion = new HuangMotion();
  const flat = motion.update(0.1, { x: 0, z: 0, rise: 0 }).rightArm;
  const raised = motion.update(0.1, { x: 0, z: 0, rise: 0.1 }).rightArm;
  assert.ok(raised > flat + 1);
});

test('getting up: the fall angle never grows, and upright is the walk pose with Huang\'s arms', () => {
  const motion = new HuangMotion();
  let before = Infinity;
  for (let rise = 0; rise <= 1.0001; rise += 0.05) {
    const pose = motion.update(0.05, { x: 0, z: 0, rise: Math.min(1, rise) });
    assert.ok(pose.fallAngle <= before + 1e-12);
    before = pose.fallAngle;
  }
  const up = motion.update(0.05, { x: 0, z: 0, rise: 1 });
  assert.equal(up.fallAngle, 0);
  assert.equal(up.hipHeight, 0.86);
  assert.equal(up.leftArm, HUANG_ARMS[0]);
  assert.equal(up.rightArm, HUANG_ARMS[1]);
});

test('after rising he swings his legs while he walks and stops when he stands still', () => {
  const motion = new HuangMotion();
  motion.update(0.1, { x: 0, z: 0, rise: 1 });
  const walking = motion.update(0.1, { x: 0.18, z: 0, rise: 1 });
  assert.ok(walking.leftLeg > 0);
  assert.equal(walking.rightLeg, -walking.leftLeg);
  let still;
  for (let i = 0; i < 60; i++) still = motion.update(0.1, { x: 0.18, z: 0, rise: 1 });
  near(still.leftLeg, 0);
  near(still.rightLeg, 0);
});

test('a HuangMotion is a HeroMotion', () => {
  assert.ok(new HuangMotion() instanceof HeroMotion);
});
