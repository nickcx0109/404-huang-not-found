import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceZombiePhase, zombieAppearance, zombiePose, ZOMBIE_TIMING } from '../web/js/play/zombieMotion.js';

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
