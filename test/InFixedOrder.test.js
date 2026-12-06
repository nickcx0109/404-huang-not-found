import test from 'node:test';
import assert from 'node:assert/strict';
import { inFixedOrder } from '../web/js/core/inFixedOrder.js';

const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

test('finishes in sorted id order even when the work completes in reverse', async () => {
  const finished = [];
  const delays = { a: 30, b: 20, c: 10 };
  await inFixedOrder(['c', 'a', 'b'], (id) => later(delays[id], id.toUpperCase()), (id, value) => {
    finished.push([id, value]);
  });
  assert.deepEqual(finished, [['a', 'A'], ['b', 'B'], ['c', 'C']]);
});

test('starts every id before the first one finishes, so the work overlaps', async () => {
  const log = [];
  await inFixedOrder(['x', 'y'], (id) => { log.push('start ' + id); return later(1, id); }, (id) => { log.push('finish ' + id); });
  assert.deepEqual(log, ['start x', 'start y', 'finish x', 'finish y']);
});

test('a repeated id is handled once, and an empty list does nothing', async () => {
  const seen = [];
  await inFixedOrder(['m', 'm'], async (id) => id, (id) => { seen.push(id); });
  await inFixedOrder([], async () => { throw new Error('never'); }, () => { throw new Error('never'); });
  assert.deepEqual(seen, ['m']);
});

test('a finish step waits for the previous one to settle', async () => {
  const order = [];
  await inFixedOrder(['p', 'q'], async (id) => id, async (id) => {
    order.push('begin ' + id);
    await later(5);
    order.push('end ' + id);
  });
  assert.deepEqual(order, ['begin p', 'end p', 'begin q', 'end q']);
});
