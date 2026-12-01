import test from 'node:test';
import assert from 'node:assert/strict';
import { IntroGate, INTRO_SEEN_KEY } from '../web/js/ui/hud/logic/IntroGate.js';

test('IntroGate plays once per tab, never on a quiet page load, and obeys ?intro=', () => {
  assert.equal(IntroGate.decide({}), true);
  assert.equal(IntroGate.decide({ seen: true }), false);
  assert.equal(IntroGate.decide({ quiet: true }), false);
  assert.equal(IntroGate.decide({ param: '1', quiet: true, seen: true }), true, '?intro=1 always plays');
  assert.equal(IntroGate.decide({ param: '0' }), false, '?intro=0 never plays');

  const store = new Map();
  const tab = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const gate = new IntroGate(tab);
  assert.equal(gate.pending, true);
  assert.equal(gate.take(), true);
  assert.equal(gate.take(), false, 'a restart in the same page does not play it again');
  assert.equal(store.get(INTRO_SEEN_KEY), '1');
  assert.equal(new IntroGate(tab).take(), false, 'a reload in the same tab does not play it again');
  assert.equal(new IntroGate(tab, { param: '1' }).take(), true);

  const cancelled = new IntroGate(null);
  cancelled.cancel();
  assert.equal(cancelled.take(), false);
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(new IntroGate(broken).take(), true, 'blocked storage still plays');
  assert.equal(new IntroGate(null, { quiet: true }).take(), false);
});
