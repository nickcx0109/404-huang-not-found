import test from 'node:test';
import assert from 'node:assert/strict';
import { SensitivityScale } from '../web/js/ui/hud/logic/SensitivityScale.js';
import { SETTINGS_DEFAULTS, SENSITIVITY } from '../web/js/core/Settings.js';

test('sensitivity reads as a multiple of the default and the stored value stays raw', () => {
  const scale = new SensitivityScale();
  assert.equal(scale.format(SETTINGS_DEFAULTS.sensitivity), '1.00×', 'the game as it ships is 1.00×');
  assert.equal(scale.format(SETTINGS_DEFAULTS.sensitivity * 2), '2.00×');
  assert.equal(scale.format(SENSITIVITY.min), '0.23×');
  assert.equal(scale.format(SENSITIVITY.max), '4.55×');
  assert.equal(scale.multiplier(NaN), 1);
  assert.ok(Math.abs(scale.valueOf(scale.multiplier(0.004)) - 0.004) < 1e-12, 'there and back again');
  assert.equal(new SensitivityScale(0.01).format(0.005), '0.50×');
  assert.throws(() => new SensitivityScale(0), RangeError);
});
