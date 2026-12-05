import test from 'node:test';
import assert from 'node:assert/strict';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';

test('FuelProgress counts what is in the lift and what is left', () => {
  const progress = new FuelProgress({ delivered: ['a', 'b', 'b'], destroyed: ['c'], required: 3, total: 5 });
  assert.equal(progress.count, 2, 'the same barrel is counted once');
  assert.equal(progress.complete, false);
  assert.equal(progress.usable, 4);
  assert.equal(progress.failed, false);
  assert.equal(new FuelProgress({ delivered: ['a', 'b', 'c'], required: 3, total: 5 }).complete, true);
  assert.equal(new FuelProgress({ destroyed: ['a', 'b', 'c'], required: 3, total: 5 }).failed, true);
});

test('FuelProgress defaults to the story: 10 of 20, nothing done', () => {
  const progress = new FuelProgress();
  assert.deepEqual([progress.count, progress.required, progress.total, progress.complete, progress.failed], [0, 10, 20, false, false]);
});

test('FuelProgress survives JSON and is frozen', () => {
  const progress = new FuelProgress({ delivered: ['a'], destroyed: ['b'], carried: { p1: 'c' }, required: 2, total: 4 });
  const back = FuelProgress.fromJSON(JSON.parse(JSON.stringify(progress)));
  assert.deepEqual(back, progress);
  assert.equal(back.carried.p1, 'c');
  assert.throws(() => { back.delivered.push('x'); }, TypeError);
});

test('FuelProgress.fromJSON refuses what it did not write', () => {
  assert.equal(FuelProgress.fromJSON(null), null);
  assert.equal(FuelProgress.fromJSON({ type: 'hold' }), null);
  assert.equal(FuelProgress.fromJSON({ type: 'fuel', version: 99 }), null);
  assert.equal(FuelProgress.fromJSON({ type: 'fuel', version: 1, delivered: 'a' }), null);
});

test('FuelProgress rejects broken parts', () => {
  assert.throws(() => new FuelProgress({ delivered: [1] }), TypeError);
  assert.throws(() => new FuelProgress({ carried: ['a'] }), TypeError);
  assert.throws(() => new FuelProgress({ carried: { p1: '' } }), TypeError);
  assert.throws(() => new FuelProgress({ required: 0 }), TypeError);
  assert.throws(() => new FuelProgress({ required: 5, total: 2 }), TypeError);
});
