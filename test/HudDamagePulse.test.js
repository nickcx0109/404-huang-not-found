import test from 'node:test';
import assert from 'node:assert/strict';
import { DamagePulse } from '../web/js/ui/hud/logic/DamagePulse.js';

test('DamagePulse makes small hits visible, big hits full, and fades to nothing', () => {
  const pulse = new DamagePulse({ fadeSeconds: 2, floor: 0.4, gain: 2 });
  assert.equal(pulse.active, false);
  pulse.hit(0.05);
  assert.equal(pulse.level, 0.5);
  pulse.update(0.5);
  assert.equal(pulse.level, 0.25);
  pulse.hit(0.6);
  assert.equal(pulse.level, 1);
  pulse.update(1);
  assert.equal(pulse.level, 0.5);
  pulse.update(5);
  assert.equal(pulse.level, 0);
  assert.equal(pulse.active, false);
});

test('DamagePulse never gets weaker from a second hit', () => {
  const pulse = new DamagePulse({ fadeSeconds: 2, floor: 0.4, gain: 2 });
  pulse.hit(0.3);
  pulse.hit(0.01);
  assert.equal(pulse.level, 1);
  pulse.hit(-1);
  assert.equal(pulse.level, 1);
  assert.throws(() => new DamagePulse({ fadeSeconds: 0 }), RangeError);
});

test('DamagePulse by default is bright for a small hit and gone in about half a second', () => {
  const pulse = new DamagePulse();
  pulse.hit(6 / 100);
  assert.ok(pulse.level >= 0.85, 'a zombie scratch is clearly visible: ' + pulse.level);
  let seconds = 0;
  while (pulse.active) {
    pulse.update(0.01);
    seconds += 0.01;
  }
  assert.ok(seconds >= 0.4 && seconds <= 0.6, 'fades in ' + seconds.toFixed(2) + ' s');
});

test('DamagePulse.hit weight shows only part of a hit, and none for no weight', () => {
  const pulse = new DamagePulse({ fadeSeconds: 1, floor: 0.8, gain: 1 });
  pulse.hit(0.1, 0);
  assert.equal(pulse.active, false);
  pulse.hit(0.1, 0.5);
  assert.ok(Math.abs(pulse.level - 0.45) < 1e-9);
  pulse.hit(0.1, 2);
  assert.ok(Math.abs(pulse.level - 0.9) < 1e-9, 'a weight above 1 counts as 1');
});
