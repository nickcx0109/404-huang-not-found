import assert from 'node:assert/strict';
import test from 'node:test';
import { MouseSpikeFilter } from '../web/js/player/MouseSpikeFilter.js';

test('normal movement is accepted from the first sample, including a quick flick', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(240, -180, 0), true);
  assert.equal(filter.accept(6, -4, 4), true);
  assert.equal(filter.accept(-239, 240, 250), true);
});

test('a fast stream can grow to 720 counts per axis, and a brief reversal stays responsive', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(120, -90, 0), true);
  assert.equal(filter.accept(350, -260, 7), true);
  assert.equal(filter.accept(720, -650, 14), true);
  assert.equal(filter.accept(721, -600, 18), false);
  assert.equal(filter.accept(-210, 200, 20), true);
});

test('an isolated spike is rejected on either axis and cannot seed a fast stream', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(9, -6, 0), true);
  assert.equal(filter.accept(10, -540, 1), false);
  assert.equal(filter.accept(310, -490, 2), false);
  assert.equal(filter.accept(2, -3, 3), true);
  assert.equal(filter.accept(NaN, 2, 4), false);
  assert.equal(filter.accept(2, Infinity, 5), false);
});

test('strong motion supports a large sample only on the same axis and in the same direction', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(185, 1, 0), true);
  assert.equal(filter.accept(-300, 1, 1), false);
  assert.equal(filter.accept(300, 250, 2), false);
  assert.equal(filter.accept(556, 1, 3), false);
  assert.equal(filter.accept(555, 1, 4), true);
});

test('reacquiring the lock or a gap over 32 ms clears support for a large delta', () => {
  const filter = new MouseSpikeFilter();
  assert.equal(filter.accept(200, 0, 0), true);
  assert.equal(filter.accept(500, 0, 32), true);
  assert.equal(filter.accept(500, 0, 65), false);
  assert.equal(filter.accept(200, 0, 66), true);
  filter.reset();
  assert.equal(filter.accept(500, 0, 67), false);
  assert.equal(filter.accept(-180, 30, 68), true);
});
