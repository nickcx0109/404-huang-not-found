import assert from 'node:assert/strict';
import test from 'node:test';
import { TrailerGate } from '../web/js/cutscenes/logic/TrailerGate.js';

test('a fresh gameplay page gets one trailer', () => {
  const gate = new TrailerGate();
  assert.equal(gate.take(), true);
  assert.equal(gate.take(), false, 'returning to the menu does not replay the trailer');
  assert.equal(new TrailerGate().take(), true, 'a fresh page gets its own trailer');
});

test('playtests and internal page changes do not replay the trailer', () => {
  const continuation = new TrailerGate();
  assert.equal(continuation.take({ continuing: true }), false);
  assert.equal(continuation.take(), false, 'returning to the menu does not turn a continuation into a fresh entry');
  assert.equal(new TrailerGate().take({ autoplay: true }), false);
});
