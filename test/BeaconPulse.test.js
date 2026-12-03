import test from 'node:test';
import assert from 'node:assert/strict';
import { BeaconPulse } from '../web/js/views/pickups/BeaconPulse.js';

test('BeaconPulse bobs a little and breathes between dim and bright without going dark', () => {
  const pulse = new BeaconPulse({ bob: 0.1, dim: 0.5, bright: 0.9 });
  let low = Infinity;
  let high = -Infinity;
  let lowest = Infinity;
  let highest = -Infinity;
  for (let time = 0; time < 10; time += 0.01) {
    const light = pulse.brightness(time);
    low = Math.min(low, light);
    high = Math.max(high, light);
    const lift = pulse.lift(time);
    lowest = Math.min(lowest, lift);
    highest = Math.max(highest, lift);
  }
  assert.ok(low >= 0.5 - 1e-9 && low < 0.51, 'dims to ' + low);
  assert.ok(high <= 0.9 + 1e-9 && high > 0.89, 'brightens to ' + high);
  assert.ok(lowest >= -0.1 - 1e-9 && highest <= 0.1 + 1e-9);
  assert.ok(highest - lowest > 0.19, 'it visibly moves');
});

test('BeaconPulse phases differ by spot and stay the same for the same spot', () => {
  const a = BeaconPulse.phaseAt(3, -7);
  assert.equal(BeaconPulse.phaseAt(3, -7), a);
  assert.notEqual(BeaconPulse.phaseAt(5, -7), a);
  for (const [x, z] of [[-40, -40], [0, 0], [12.5, -3], [100, 80]]) {
    const phase = BeaconPulse.phaseAt(x, z);
    assert.ok(phase >= 0 && phase < Math.PI * 2);
  }
  const pulse = new BeaconPulse();
  assert.notEqual(pulse.brightness(1, BeaconPulse.phaseAt(0, 0)), pulse.brightness(1, BeaconPulse.phaseAt(3, 1)));
});

test('BeaconPulse rejects a range that would be brighter than full or dimmer than its top', () => {
  assert.throws(() => new BeaconPulse({ bright: 1.2 }), RangeError);
  assert.throws(() => new BeaconPulse({ dim: 0.9, bright: 0.5 }), RangeError);
});
