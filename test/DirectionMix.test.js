import test from 'node:test';
import assert from 'node:assert/strict';
import { DirectionMix } from '../web/js/game/horde/DirectionMix.js';

const DEGREES = Math.PI / 180;

/** Every bearing picked for rolls spread over [0, 1), including the very ends of each sector. */
function picks(mix, steps = 2000) {
  const bearings = [];
  for (let a = 0; a < steps; a++) {
    for (const b of [0, 0.5, 1 - 1e-12]) {
      const rolls = [a / steps, b];
      bearings.push(mix.pick(() => rolls.shift()));
    }
  }
  for (const edge of [0, 1e-12, 1 - 1e-12]) {
    const rolls = [edge, edge];
    bearings.push(mix.pick(() => rolls.shift()));
  }
  return bearings;
}

test('a back weight of 0 never picks the back sector, even at the ends of the roll', () => {
  const mix = new DirectionMix({ front: 0.6, sides: 0.4, back: 0 }, { front: 90, back: 90 });
  for (const bearing of picks(mix)) assert.notEqual(mix.sectorOf(bearing), 'back', `bearing ${bearing / DEGREES}°`);
});

test('a back arc of 180 with back weight 0 keeps every pick in the front half', () => {
  const mix = new DirectionMix({ front: 0.6, sides: 0.4, back: 0 }, { front: 90, back: 180 });
  const bearings = picks(mix);
  for (const bearing of bearings) assert.ok(Math.abs(bearing) <= Math.PI / 2 + 1e-9, `bearing ${bearing / DEGREES}°`);
  assert.ok(bearings.some(bearing => Math.abs(bearing) > 60 * DEGREES), 'the sides are still used');
});

test('allows() is false only for bearings in a sector with no weight', () => {
  const mix = new DirectionMix({ front: 0.6, sides: 0.4, back: 0 }, { front: 90, back: 180 });
  assert.equal(mix.allows(0), true);
  assert.equal(mix.allows(80 * DEGREES), true);
  assert.equal(mix.allows(-80 * DEGREES), true);
  assert.equal(mix.allows(100 * DEGREES), false);
  assert.equal(mix.allows(Math.PI), false);
  const all = new DirectionMix({ front: 0.45, sides: 0.35, back: 0.2 }, { front: 90, back: 90 });
  assert.equal(all.allows(Math.PI), true);
});
