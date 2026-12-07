import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceZombiePhase, BOSS_SCALE, hitEnvelope, zombieAppearance, zombieFall, zombiePose, zombieScale,
  zombieStride, zombieTempo, ZOMBIE_TIMING } from '../web/js/play/zombieMotion.js';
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

test('the boss is an 8 times giant (about 14 m), unmistakable beside the four zombies', () => {
  const boss = zombieAppearance('boss');
  assert.ok(boss && Object.isFrozen(boss));
  assert.equal(BOSS_SCALE, 8);
  assert.equal(BOSS_SCALE, BOSS_RULES.scale, 'drawn at the size its hit volume has: one number in BossRules');
  assert.equal(boss.scale, BOSS_SCALE);
  assert.equal(zombieScale('boss'), 8);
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

/** Metres a foot travels front to back in one half step at a walking swing of `gait` (legs 0.82 m, swing 0.58 rad). */
const footSweep = gait => 2 * 0.82 * Math.sin(0.58 * gait);

test('the boss takes slow, giant strides at its walking speed, and its feet do not slide', () => {
  const look = zombieAppearance('boss');
  assert.ok(look.stride <= 1, 'within what its own (scaled) feet can swing');
  assert.equal(zombieStride(look), look.stride * BOSS_SCALE, 'a body 8 times as big covers 8 times the ground');
  // Its legs swing only as far as the body travels per half step, so the planted foot stays put.
  const sweep = footSweep(look.swing);
  assert.ok(Math.abs(sweep - look.stride) / look.stride < 0.1, `feet sweep ${sweep.toFixed(2)} m per ${look.stride} m`);
  // A body N times as tall steps sqrt(N) times as slowly as a life-size one (a pendulum): a walker's 0.7 to 3.8
  // steps a second become about 0.25 to 1.3 for the giant. It walks at about 2.2 to 3.0 m/s (BossRules).
  const slow = Math.sqrt(BOSS_SCALE);
  assert.equal(zombieTempo(BOSS_SCALE), slow, 'and falls that much more slowly too');
  for (const speed of [BOSS_RULES.speed, 2.6, BOSS_RULES.phaseTwoSpeed]) {
    const rate = speed / (2 * zombieStride(look));
    assert.ok(rate >= 0.7 / slow && rate <= 3.8 / slow, `boss at ${speed} m/s steps ${rate.toFixed(2)} times a second`);
    assert.ok(rate < 2.5 / (2 * zombieStride(zombieAppearance('tank'))), 'heavier steps than even a tank');
  }
});

test('a life-size zombie keeps its full swing and its tempo; the boss topples past its own feet', () => {
  for (const type of ['walker', 'runner', 'tank', 'exploder', 'pouncer']) {
    const look = zombieAppearance(type);
    assert.equal(look.swing ?? 1, 1, type);
    assert.equal(look.topple ?? 0, 0, type);
    assert.equal(zombieTempo(look.scale), 1, type);
  }
  assert.ok(zombieAppearance('boss').topple > 0.86, 'its hips land further back than they stood high');
  assert.equal(zombieFall(0), 0);
  assert.equal(zombieFall(ZOMBIE_TIMING.fall / 2), 0.5);
  assert.equal(zombieFall(ZOMBIE_TIMING.fall * 3), 1);
});
