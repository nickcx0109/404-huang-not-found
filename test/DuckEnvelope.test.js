import test from 'node:test';
import assert from 'node:assert/strict';
import { DuckEnvelope } from '../web/js/audio/DuckEnvelope.js';

/** Stands in for an AudioParam: remembers the automation it was given. */
function fakeParam(value = 1) {
  const calls = [];
  return {
    value, calls,
    cancelScheduledValues: time => calls.push(['cancel', time]),
    setValueAtTime: (v, time) => calls.push(['set', v, time]),
    linearRampToValueAtTime: (v, time) => calls.push(['ramp', v, time]),
  };
}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' is not ' + expected);

test('DuckEnvelope dips about 6 dB for a moment and comes back within about 0.6 s', () => {
  const duck = new DuckEnvelope();
  assert.equal(duck.gainAt(0), 1);
  close(duck.gainAt(duck.attack), duck.depth);
  close(duck.gainAt(duck.attack + duck.hold / 2), duck.depth);
  assert.ok(duck.gainAt(duck.attack + duck.hold + duck.release / 2) > duck.depth);
  assert.equal(duck.gainAt(duck.length), 1);
  assert.ok(20 * Math.log10(duck.depth) <= -5.5, 'at least about 6 dB down');
  assert.ok(duck.length <= 0.6);
});

test('DuckEnvelope.apply writes the dip as automation starting from the current gain', () => {
  const duck = new DuckEnvelope({ depth: 0.5, attack: 0.01, hold: 0.2, release: 0.3 });
  const param = fakeParam(0.8);
  duck.apply(param, 10);
  assert.deepEqual(param.calls.map(call => call[0]), ['cancel', 'set', 'ramp', 'set', 'ramp']);
  assert.deepEqual(param.calls[1], ['set', 0.8, 10]);
  close(param.calls[2][2], 10.01);
  assert.equal(param.calls[2][1], 0.5);
  close(param.calls[3][2], 10.21);
  assert.deepEqual([param.calls[4][1]], [1]);
  close(param.calls[4][2], 10.51);
});

test('DuckEnvelope rejects a dip that would make things louder or never end', () => {
  assert.throws(() => new DuckEnvelope({ depth: 1.5 }), RangeError);
  assert.throws(() => new DuckEnvelope({ release: 0 }), RangeError);
});
