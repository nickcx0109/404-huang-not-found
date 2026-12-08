import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_RULES, bossRules, bossHealth } from '../web/js/enemies/boss/BossRules.js';

test('BOSS_RULES holds the decided numbers and cannot be changed', () => {
  assert.ok(Object.isFrozen(BOSS_RULES));
  assert.equal(BOSS_RULES.health, 26400);
  assert.deepEqual(BOSS_RULES.healthShares, [0.25, 0.5, 1]);
  assert.ok(Object.isFrozen(BOSS_RULES.healthShares));
  assert.equal(BOSS_RULES.swipeDamage, 40);
  assert.equal(BOSS_RULES.slamDamage, 50);
  assert.equal(BOSS_RULES.slamRadius, 7);
  assert.equal(BOSS_RULES.slamWindup, 1.2);
  assert.equal(BOSS_RULES.chargeDamage, 50);
  assert.equal(BOSS_RULES.scale, 8);
  assert.equal(BOSS_RULES.entrance, 2.5);
  assert.equal(BOSS_RULES.phaseTwoAt, 0.5);
  assert.ok(BOSS_RULES.phaseTwoSpeed > BOSS_RULES.speed);
  assert.ok(BOSS_RULES.phaseTwoCooldownScale < 1);
  assert.deepEqual([BOSS_RULES.pushScale, BOSS_RULES.stunScale], [0, 0], 'no hit ever rocks it');
  assert.equal(BOSS_RULES.summonCount, 10);
  assert.equal(BOSS_RULES.phaseTwoSummonCount, 14);
  assert.equal(BOSS_RULES.summonCap, 24);
});

test('the giant body still leaves every attack readable and dodgeable', () => {
  const body = 0.35 * BOSS_RULES.scale; // a zombie's walking radius times the scale
  const player = 0.35;
  const walk = 4.5;
  assert.ok(BOSS_RULES.slamRadius > body + 3, 'the slam ring lies well outside the body');
  assert.ok(BOSS_RULES.slamTrigger > body + player, 'it slams a player standing at its body');
  // From where the slam starts, a walking player is out of the ring before it lands.
  assert.ok(BOSS_RULES.slamTrigger + walk * BOSS_RULES.slamWindup > BOSS_RULES.slamRadius + player + 0.5);
  // Even from touching its body.
  assert.ok(body + player + walk * BOSS_RULES.slamWindup > BOSS_RULES.slamRadius + player);
  // A player on the charge line can walk out of the lane (half as wide as the body plus their own) in the wind-up.
  assert.ok(walk * BOSS_RULES.chargeWindup > body + player);
  assert.ok(BOSS_RULES.chargeMinRange > body + player + BOSS_RULES.swipeReach, 'no charge from swiping distance');
  assert.ok(BOSS_RULES.phaseTwoSpeed <= walk, 'never faster than a walking player');
  assert.ok(BOSS_RULES.summonRadius > body, 'the summon ring shows outside the body');
});

test('bossHealth is a quarter of the full health for one player, half for two, all of it for three', () => {
  assert.equal(bossHealth(1), 6600);
  assert.equal(bossHealth(2), 13200);
  assert.equal(bossHealth(3), 26400);
  assert.equal(bossHealth(4), 26400, 'a bigger team uses the last share');
  assert.equal(bossHealth(2, bossRules({ health: 1000, healthShares: [0.1, 0.6, 1, 2] })), 600);
  assert.equal(bossHealth(5, bossRules({ health: 1000, healthShares: [0.1, 0.6, 1, 2] })), 2000);
  for (const bad of [0, -1, 1.5, NaN, '2', undefined]) assert.throws(() => bossHealth(bad), RangeError);
});

test('bossRules rejects health shares that make no game', () => {
  for (const healthShares of [[], [0, 1], [-0.5, 1], [0.5, NaN], [1, 0.5], [0.25, 1, 0.5], 1, 'a', null]) {
    assert.throws(() => bossRules({ healthShares }), RangeError, JSON.stringify(healthShares));
  }
  assert.deepEqual(bossRules({ healthShares: [1, 1, 1] }).healthShares, [1, 1, 1]);
});


test('bossRules applies overrides, ignores unknown keys and returns a frozen copy', () => {
  const rules = bossRules({ slamDamage: 50, unknown: 3 });
  assert.equal(rules.slamDamage, 50);
  assert.equal(rules.swipeDamage, BOSS_RULES.swipeDamage);
  assert.equal('unknown' in rules, false);
  assert.ok(Object.isFrozen(rules));
  assert.deepEqual(bossRules(), BOSS_RULES);
});

test('bossRules rejects numbers that make no game', () => {
  for (const overrides of [
    { health: 0 }, { swipeDamage: -1 }, { entrance: -1 }, { entrance: NaN }, { slamRadius: NaN }, { chargeSpeed: 0 }, { speed: Infinity },
    { phaseTwoAt: 0 }, { phaseTwoAt: 1 }, { phaseTwoCooldownScale: 0 }, { phaseTwoCooldownScale: 1.2 },
    { scale: 0.5 }, { pushScale: 2 }, { stunScale: 1.5 }, { slamTrigger: 7.5 },
    { summonCount: 2.5 }, { phaseTwoSummonCount: -1 }, { summonCap: 1.5 }, { summonWindup: 0 },
    { summonRunnerShare: 1.2 }, { summonNearShare: 2 }, { summonRingMin: 9 },
    { chargeMinRange: 22 }, { slamWindup: 0 }, { chargeWindup: 0 }, { swipeDamage: '30' },
  ]) {
    assert.throws(() => bossRules(overrides), RangeError, JSON.stringify(overrides));
  }
});
