import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_RULES, bossRules, bossHealth } from '../web/js/enemies/boss/BossRules.js';

test('BOSS_RULES holds the decided numbers and cannot be changed', () => {
  assert.ok(Object.isFrozen(BOSS_RULES));
  assert.equal(BOSS_RULES.health, 2400);
  assert.equal(BOSS_RULES.healthPerExtraPlayer, 0.6);
  assert.equal(BOSS_RULES.swipeDamage, 30);
  assert.equal(BOSS_RULES.slamDamage, 35);
  assert.equal(BOSS_RULES.slamRadius, 4);
  assert.equal(BOSS_RULES.slamWindup, 1);
  assert.equal(BOSS_RULES.chargeDamage, 40);
  assert.equal(BOSS_RULES.scale, 2.2);
  assert.equal(BOSS_RULES.entrance, 2.5);
  assert.equal(BOSS_RULES.phaseTwoAt, 0.5);
  assert.ok(BOSS_RULES.phaseTwoSpeed > BOSS_RULES.speed);
  assert.ok(BOSS_RULES.phaseTwoCooldownScale < 1);
  assert.ok(BOSS_RULES.pushScale <= 0.1 && BOSS_RULES.stunScale <= 0.35, 'at least as heavy as a tank');
});

test('bossHealth is 2400 for one player and 60% more for each extra player', () => {
  assert.equal(bossHealth(1), 2400);
  assert.equal(bossHealth(2), 3840);
  assert.equal(bossHealth(3), 5280);
  assert.equal(bossHealth(2, bossRules({ health: 1000, healthPerExtraPlayer: 0.5 })), 1500);
  for (const bad of [0, -1, 1.5, NaN, '2', undefined]) assert.throws(() => bossHealth(bad), RangeError);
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
    { scale: 0.5 }, { pushScale: 2 }, { stunScale: 1.5 }, { slamTrigger: 5 },
    { chargeMinRange: 18 }, { slamWindup: 0 }, { chargeWindup: 0 }, { swipeDamage: '30' },
  ]) {
    assert.throws(() => bossRules(overrides), RangeError, JSON.stringify(overrides));
  }
});
