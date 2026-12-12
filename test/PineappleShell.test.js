import test from 'node:test';
import assert from 'node:assert/strict';
import { pineappleBlocks } from '../web/js/views/weapons/models/pineappleShell.js';

const egg = y => 0.03 * Math.sqrt(1 - (y / 0.05) ** 2);
const shape = { radiusAt: egg, rows: [-0.03, -0.01, 0.01, 0.03], columns: 8 };

function triangles(positions) {
  const list = [];
  for (let i = 0; i < positions.length; i += 9) {
    list.push([0, 3, 6].map(offset => positions.slice(i + offset, i + offset + 3)));
  }
  return list;
}

test('every block is a top and four sides: ten triangles', () => {
  const positions = pineappleBlocks(shape);
  assert.equal(positions.length, 3 * 8 * 10 * 9);
  assert.ok(positions.every(Number.isFinite));
});

test('every face looks away from the axis of the body', () => {
  for (const [a, b, c] of triangles(pineappleBlocks(shape))) {
    const u = b.map((value, i) => value - a[i]);
    const v = c.map((value, i) => value - a[i]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const middle = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3);
    // a block's own middle: on the axis side of every one of its faces
    const angle = Math.atan2(middle[0], middle[2]);
    const row = shape.rows.findIndex((low, i) => middle[1] >= low && middle[1] <= shape.rows[i + 1]);
    const height = (shape.rows[row] + shape.rows[row + 1]) / 2;
    const step = Math.PI * 2 / shape.columns;
    const centre = (Math.floor(((angle + Math.PI * 2) % (Math.PI * 2)) / step) + 0.5) * step;
    const inside = [Math.sin(centre) * egg(height) * 0.9, height, Math.cos(centre) * egg(height) * 0.9];
    const outward = middle.map((value, i) => value - inside[i]);
    assert.ok(normal[0] * outward[0] + normal[1] * outward[1] + normal[2] * outward[2] > 0);
  }
});

test('the tops stand out of the body and the feet are sunk into it', () => {
  const positions = pineappleBlocks({ ...shape, rise: 0.004, sink: 0.002 });
  let highest = -Infinity;
  let lowest = Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const off = Math.hypot(positions[i], positions[i + 2]) - egg(positions[i + 1]);
    highest = Math.max(highest, off);
    lowest = Math.min(lowest, off);
  }
  assert.ok(Math.abs(highest - 0.004) < 1e-9);
  assert.ok(Math.abs(lowest + 0.002) < 1e-9);
});
