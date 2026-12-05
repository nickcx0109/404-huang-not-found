import test from 'node:test';
import assert from 'node:assert/strict';
import { FUEL_RULES, fuelRules } from '../web/js/game/fuel/FuelRules.js';

test('fuel rules follow the story and take overrides', () => {
  assert.equal(FUEL_RULES.required, 10);
  assert.equal(FUEL_RULES.total, 20);
  assert.ok(FUEL_RULES.carrySpeed < 1);
  const rules = fuelRules({ required: 3, total: 5, unknown: 7 });
  assert.deepEqual([rules.required, rules.total, rules.unknown], [3, 5, undefined]);
  assert.equal(rules.blastDamage, FUEL_RULES.blastDamage);
  assert.throws(() => fuelRules({ required: 0 }), RangeError);
  assert.throws(() => fuelRules({ required: 5, total: 4 }), RangeError);
  assert.throws(() => fuelRules({ carrySpeed: 0 }), RangeError);
  assert.throws(() => fuelRules({ carrySpeed: 1.2 }), RangeError);
  assert.throws(() => fuelRules({ blastDamage: -1 }), RangeError);
});
