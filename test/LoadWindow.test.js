import test from 'node:test';
import assert from 'node:assert/strict';
import { LoadWindow } from '../web/js/cutscenes/logic/LoadWindow.js';

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
const tick = () => new Promise(resolve => setImmediate(resolve));

test('a window runs at most `limit` loads and starts the next one in order when one settles', async () => {
  const window = new LoadWindow(2);
  const started = [];
  const gates = [0, 1, 2, 3].map(deferred);
  const results = gates.map((gate, index) => window.enqueue(() => { started.push(index); return gate.promise; }));
  assert.deepEqual(results, [true, true, false, false]);
  assert.deepEqual(started, [0, 1]);
  assert.equal(window.waiting, 2);

  gates[1].resolve();
  await tick();
  assert.deepEqual(started, [0, 1, 2]);
  gates[0].resolve();
  await tick();
  assert.deepEqual(started, [0, 1, 2, 3]);
  assert.equal(window.running, 2);
  gates[2].resolve();
  gates[3].resolve();
  await tick();
  assert.equal(window.running, 0);
  assert.equal(window.waiting, 0);
});

test('a load that fails or throws still frees its place', async () => {
  const window = new LoadWindow(1);
  const started = [];
  window.enqueue(() => Promise.reject(new Error('boom')));
  window.enqueue(() => { started.push('throws'); throw new Error('boom'); });
  window.enqueue(() => { started.push('last'); return Promise.resolve(); });
  await tick();
  await tick();
  assert.deepEqual(started, ['throws', 'last']);
  assert.equal(window.running, 0);
});

test('clear forgets the loads that have not started', async () => {
  const window = new LoadWindow(1);
  const gate = deferred();
  const started = [];
  window.enqueue(() => gate.promise);
  window.enqueue(() => { started.push('later'); });
  window.clear();
  gate.resolve();
  await tick();
  assert.deepEqual(started, []);
});

test('the limit must be a whole number of at least 1', () => {
  for (const bad of [0, -1, 1.5, NaN, '2']) assert.throws(() => new LoadWindow(bad), RangeError);
});
