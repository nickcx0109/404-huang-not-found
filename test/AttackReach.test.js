import test from 'node:test';
import assert from 'node:assert/strict';
import { AttackReach } from '../web/js/enemies/AttackReach.js';
import { ATTACK_REACH_SETTINGS } from '../web/js/enemies/attackReachSettings.js';

test('AttackReach allows the same height and a low box, refuses a tall box', () => {
  const reach = new AttackReach();
  assert.equal(reach.allows(0, 0), true);
  assert.equal(reach.allows(0, 0.45), true);
  assert.equal(reach.allows(0, ATTACK_REACH_SETTINGS.up), true);
  assert.equal(reach.allows(0, 1.15), false);
  assert.equal(reach.allows(0, 1.4), false);
});

test('AttackReach counts a player at the top of a jump over flat ground as in reach', () => {
  assert.equal(new AttackReach().allows(0, 0.81), true);
});

test('AttackReach limits a target far below the attacker', () => {
  const reach = new AttackReach({ up: 1, down: 0.5 });
  assert.equal(reach.allows(3, 2.6), true);
  assert.equal(reach.allows(3, 0), false);
});

test('AttackReach rejects settings that are not metres', () => {
  assert.throws(() => new AttackReach({ up: -1, down: 1 }), RangeError);
  assert.throws(() => new AttackReach({ up: 1, down: NaN }), RangeError);
});
