import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceZombiePhase, BOSS_SCALE, hitEnvelope, zombieAppearance, zombiePose, zombieScale, zombieStride,
  ZOMBIE_TIMING } from '../web/js/play/zombieMotion.js';
import { BOSS_RULES } from '../web/js/enemies/boss/BossRules.js';

test('the four registered zombies have distinct silhouettes and clothing', () => {
  const types = ['walker', 'runner', 'tank', 'exploder'];
  const looks = types.map(zombieAppearance);
  assert.ok(looks.every(look => look && Object.isFrozen(look) && look.stride > 0));
  assert.equal(new Set(looks.map(look => look.coat)).size, types.length);
  assert.ok(zombieAppearance('runner').hunch > zombieAppearance('walker').hunch);
  assert.ok(zombieAppearance('tank').width > zombieAppearance('walker').width);
  assert.ok(zombieAppearance('exploder').abdomen > 1);
  assert.equal(zombieAppearance('constructor'), undefined);
});

test('the boss is an 8 times giant, unmistakable beside the four zombies', () => {
  const boss = zombieAppearance('boss');
  assert.ok(boss && Object.isFrozen(boss));
  assert.equal(BOSS_SCALE, 8);
  assert.equal(BOSS_SCALE, BOSS_RULES.scale, 'drawn at the size its hit volume has: one number in BossRules');
  assert.equal(boss.scale, BOSS_SCALE);
  assert.equal(zombieScale('boss'), BOSS_SCALE);
  const others = ['walker', 'runner', 'tank', 'exploder'].map(zombieAppearance);
  for (const look of others) {
    assert.equal(look.scale ?? 1, 1, 'a normal zombie is drawn at its normal size');
    for (const colour of ['coat', 'trousers', 'skin']) assert.notEqual(boss[colour], look[colour], colour);
  }
  assert.equal(zombieScale('walker'), 1);
  assert.equal(zombieScale('nobody'), 1);
  assert.ok(boss.width > Math.max(...others.map(look => look.width)), 'the widest shoulders');
  assert.ok(boss.reach > 1, 'long arms');
  assert.ok(boss.hunch > zombieAppearance('walker').hunch, 'hunched');
  assert.ok(boss.recoil < zombieAppearance('tank').recoil, 'barely rocked by a hit');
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

test('every zombie steps at a natural rate for its speed, so its feet do not slide', async () => {
  const { Walker } = await import('../web/js/enemies/Walker.js');
  const { Runner } = await import('../web/js/enemies/Runner.js');
  const { Tank } = await import('../web/js/enemies/Tank.js');
  const { Exploder } = await import('../web/js/enemies/Exploder.js');
  const deps = { events: { on() {}, emit() {} }, pathFinder: { radius: 0.35, height: 1.8, createRoute: () => ({ points: [], length: 0 }) } };
  const classes = { walker: Walker, runner: Runner, tank: Tank, exploder: Exploder };
  const rates = {};
  for (const [type, EnemyType] of Object.entries(classes)) {
    const { speed } = new EnemyType(deps);
    const look = zombieAppearance(type);
    assert.ok(look.stride <= 1, `${type}: the body advances ${look.stride} m per half step, more than the feet can swing`);
    rates[type] = speed / (2 * zombieStride(look)); // full steps (one leg round) per second
    assert.ok(rates[type] >= 0.7 && rates[type] <= 3.8, `${type} steps ${rates[type].toFixed(2)} times a second`);
  }
  assert.ok(rates.runner > rates.walker && rates.walker > rates.tank, 'the faster the zombie, the quicker its legs');
});

test('the boss takes slow, giant strides at its walking speed, and its feet do not slide', () => {
  const look = zombieAppearance('boss');
  assert.ok(look.stride <= 1, 'within what its own (scaled) feet can swing');
  assert.equal(zombieStride(look), look.stride * BOSS_SCALE, 'a body BOSS_SCALE times as big covers that many times the ground');
  // The boss walks at its phase 1 to phase 2 speed (its rules live with the Boss entity). A 14 m giant strides
  // slowly: fewer steps a second than any zombie, but still a visible walk.
  for (const speed of [BOSS_RULES.speed, (BOSS_RULES.speed + BOSS_RULES.phaseTwoSpeed) / 2, BOSS_RULES.phaseTwoSpeed]) {
    const rate = speed / (2 * zombieStride(look));
    assert.ok(rate >= 0.3 && rate <= 3.8, `boss at ${speed} m/s steps ${rate.toFixed(2)} times a second`);
    assert.ok(rate < 2.5 / (2 * zombieStride(zombieAppearance('tank'))), 'heavier steps than even a tank');
  }
});
