import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceZombiePhase, hitEnvelope, zombieAppearance, zombiePose, ZOMBIE_TIMING } from '../web/js/play/zombieMotion.js';

test('the four registered zombies have distinct silhouettes and clothing', () => {
  const types = ['walker', 'runner', 'tank', 'exploder'];
  const looks = types.map(zombieAppearance);
  assert.ok(looks.every(look => look && Object.isFrozen(look) && look.stride > 0));
  assert.equal(new Set(looks.map(look => look.coat)).size, types.length);
  assert.ok(zombieAppearance('runner').hunch > zombieAppearance('walker').hunch);
  assert.ok(zombieAppearance('tank').width > zombieAppearance('walker').width);
  assert.ok(zombieAppearance('exploder').abdomen > 1);
  assert.equal(zombieAppearance('boss'), undefined);
  assert.equal(zombieAppearance('constructor'), undefined);
});

test('walk phase follows distance, wraps after two steps, and swings opposite legs', () => {
  const stride = 0.65;
  const phase = advanceZombiePhase(0, stride / 2, stride);
  assert.equal(phase, Math.PI / 2);
  assert.equal(advanceZombiePhase(phase, 0, stride), phase);
  assert.equal(advanceZombiePhase(0, stride * 2, stride), 0);
  const pose = zombiePose(phase, 1, Infinity, 0);
  assert.equal(pose.leftLeg, -pose.rightLeg);
  assert.ok(pose.leftLeg > 0);
  assert.equal(zombiePose(phase, 0, Infinity, 0).leftLeg, 0);
});

test('a strike reaches forward and settles, and a fallen zombie stops stepping', () => {
  const idle = zombiePose(0, 0, Infinity, 0);
  const attack = zombiePose(0, 0, ZOMBIE_TIMING.attack / 2, 0);
  assert.ok(attack.leftArm > idle.leftArm && attack.rightArm > idle.rightArm && attack.lean < idle.lean);
  assert.deepEqual(zombiePose(0, 0, ZOMBIE_TIMING.attack, 0), idle);
  assert.equal(zombiePose(0, 0, Infinity, ZOMBIE_TIMING.fall / 2).fall, Math.PI / 4);
  const dead = zombiePose(Math.PI / 2, 1, Infinity, ZOMBIE_TIMING.fall);
  assert.equal(dead.fall, Math.PI / 2);
  assert.equal(Math.abs(dead.leftLeg) + Math.abs(dead.rightLeg), 0);
});

test('a hit throws the body back, flings the arms up, snaps the head and then settles', () => {
  const hit = { seconds: 0.4, lean: 0.5, head: 0.7 };
  assert.equal(hitEnvelope(-1, 0.4), 0);
  assert.equal(hitEnvelope(0, 0.4), 0);
  assert.ok(Math.abs(hitEnvelope(0.08, 0.4) - 1) < 1e-9, 'full a fifth of the way in');
  assert.ok(hitEnvelope(0.2, 0.4) < 1 && hitEnvelope(0.2, 0.4) > hitEnvelope(0.3, 0.4));
  assert.equal(hitEnvelope(0.4, 0.4), 0);
  const idle = zombiePose(0, 0, Infinity, 0);
  const struck = zombiePose(0, 0, Infinity, 0, 0.08, hit);
  assert.ok(struck.lean > idle.lean, 'tipped back (a strike leans forward, which is negative)');
  assert.ok(struck.head > 0 && struck.leftArm > idle.leftArm && struck.rightArm > idle.rightArm);
  assert.deepEqual(zombiePose(0, 0, Infinity, 0, 0.4, hit), idle, 'settled');
  assert.deepEqual(zombiePose(0, 0, Infinity, 0, 0.08, null), idle, 'no reaction, no change');
  const striding = zombiePose(Math.PI / 2, 1, Infinity, 0);
  const staggering = zombiePose(Math.PI / 2, 1, Infinity, 0, 0.08, { seconds: 0.4, lean: 0, head: 0 });
  assert.ok(Math.abs(staggering.leftLeg) < Math.abs(striding.leftLeg), 'the stride gives way to the hit');
});

test('a tank tips back less than a walker, a runner more', () => {
  assert.ok(zombieAppearance('tank').recoil < zombieAppearance('walker').recoil);
  assert.ok(zombieAppearance('runner').recoil > zombieAppearance('walker').recoil);
});
