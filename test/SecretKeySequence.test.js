import test from 'node:test';
import assert from 'node:assert/strict';
import { SecretKeySequence, SECRET_CODE, SECRET_PRESSES, SECRET_WITHIN_MS } from '../web/js/ui/hud/logic/SecretKeySequence.js';

function clock() {
  const state = { time: 0 };
  return { state, now: () => state.time };
}

const c = { code: 'KeyC' };

test('the default secret is C five times within two seconds', () => {
  assert.equal(SECRET_CODE, 'KeyC');
  assert.equal(SECRET_PRESSES, 5);
  assert.equal(SECRET_WITHIN_MS, 2000);
  const { state, now } = clock();
  const secret = new SecretKeySequence({ now });
  const answers = [];
  for (let press = 0; press < 5; press++) {
    state.time += 300;
    answers.push(secret.press(c));
  }
  assert.deepEqual(answers, [false, false, false, false, true]);
  assert.deepEqual(secret.times, [], 'it starts over after it fired');
  assert.equal(secret.press(c), false, 'the sixth press is the first of the next sequence');
});

test('presses older than the window fall away; a slow player never opens it', () => {
  const { state, now } = clock();
  const secret = new SecretKeySequence({ now, presses: 3, withinMs: 1000 });
  assert.equal(secret.press(c), false);
  state.time = 600;
  assert.equal(secret.press(c), false);
  state.time = 1200; // the first press is now 1.2 s old
  assert.equal(secret.press(c), false);
  state.time = 1500;
  assert.equal(secret.press(c), true, 'the last three are within one second');
  const slow = new SecretKeySequence({ now, presses: 3, withinMs: 1000 });
  for (let press = 0; press < 10; press++) {
    state.time += 600;
    assert.equal(slow.press(c), false);
  }
});

test('another key, a held key and Ctrl+C start over or do not count', () => {
  const { state, now } = clock();
  const secret = new SecretKeySequence({ now, presses: 3 });
  const tap = event => { state.time += 100; return secret.press(event); };
  tap(c);
  tap(c);
  assert.equal(tap({ code: 'ArrowDown' }), false);
  assert.equal(tap(c), false, 'another key in between started over');
  assert.equal(tap({ code: 'KeyC', repeat: true }), false);
  assert.equal(secret.times.length, 1, 'a held key\'s repeats are not presses');
  assert.equal(tap({ code: 'KeyC', ctrlKey: true }), false);
  assert.equal(secret.times.length, 0, 'Ctrl+C copies, it is not part of the secret');
  for (const modifier of ['altKey', 'metaKey']) assert.equal(tap({ code: 'KeyC', [modifier]: true }), false);
  tap(c);
  tap(c);
  assert.equal(tap(c), true);
  assert.equal(tap(null), false);
});

test('a sequence of one press is refused', () => {
  assert.throws(() => new SecretKeySequence({ presses: 1 }), RangeError);
  assert.throws(() => new SecretKeySequence({ presses: 2.5 }), RangeError);
});
