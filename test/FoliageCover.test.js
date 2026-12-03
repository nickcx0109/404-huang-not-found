import test from 'node:test';
import assert from 'node:assert/strict';
import { FoliageCover } from '../web/js/game/horde/FoliageCover.js';

test('a trunk across the line blocks it; one beside the line or past its end does not', () => {
  const cover = new FoliageCover([{ x: 0, z: -10, radius: 0.4 }]);
  assert.equal(cover.blocks(0, 0, 0, -20), true);
  assert.equal(cover.blocks(0, 0, 0.3, -20), true, 'grazing the trunk');
  assert.equal(cover.blocks(2, 0, 2, -20), false, 'passes beside it');
  assert.equal(cover.blocks(0, 0, 0, -9), false, 'ends before it');
  assert.equal(cover.blocks(0, -30, 0, -11), false, 'starts after it');
});

test('trunks are found in every grid cell, also across cell borders and at negative coordinates', () => {
  const trunks = [];
  for (let x = -40; x <= 40; x += 7.3) for (let z = -40; z <= 40; z += 6.1) trunks.push({ x, z, radius: 0.3 });
  const cover = new FoliageCover(trunks);
  // Compare the grid look-up with a plain check of every trunk on many random lines.
  let state = 9;
  const rnd = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648) * 90 - 45;
  for (let n = 0; n < 2000; n++) {
    const [ax, az, bx, bz] = [rnd(), rnd(), rnd(), rnd()];
    const dx = bx - ax, dz = bz - az, lengthSq = dx * dx + dz * dz;
    const brute = trunks.some(({ x, z, radius }) => {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < radius;
    });
    assert.equal(cover.blocks(ax, az, bx, bz), brute, `${ax},${az} -> ${bx},${bz}`);
  }
});

test('fromLevel takes the named props with a size, radius half the narrower width times the scale', () => {
  const level = { props: [
    { name: 'tree', x: 3, z: 4, size: { w: 0.6, h: 9, d: 0.8 } },
    { name: 'tree', x: 9, z: 9, size: null },
    { name: 'rock', x: 0, z: 0, size: { w: 2, h: 1, d: 2 } },
  ] };
  const cover = FoliageCover.fromLevel(level, ['tree'], 0.5);
  assert.equal(cover.size, 1);
  assert.deepEqual({ ...cover.trunks[0] }, { x: 3, z: 4, radius: 0.15 });
  assert.equal(FoliageCover.fromLevel({}, ['tree']).size, 0);
  assert.equal(new FoliageCover().blocks(0, 0, 10, 10), false);
  assert.throws(() => new FoliageCover([{ x: 0, z: 0, radius: 0 }]), RangeError);
});
