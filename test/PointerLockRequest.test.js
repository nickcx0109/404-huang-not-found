import assert from 'node:assert/strict';
import test from 'node:test';
import { PointerLockRequest } from '../web/js/player/PointerLockRequest.js';

const raw = [{ unadjustedMovement: true }];
const flush = () => new Promise(resolve => setImmediate(resolve));

/** Manual clock: timers only fire when the test advances time. */
function fakeClock() {
  let time = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => time,
    setTimeout(fn, ms) { const id = nextId++; timers.set(id, { fn, at: time + ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    get timerCount() { return timers.size; },
    async advance(ms) {
      const end = time + ms;
      for (;;) {
        await flush();
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        time = Math.max(time, due[1].at);
        due[1].fn();
      }
      time = end;
      await flush();
    },
  };
}

function fixture(request, options = {}) {
  const doc = Object.assign(new EventTarget(), { pointerLockElement: null, hasFocus: () => true });
  const calls = [];
  const element = {
    requestPointerLock(...args) {
      calls.push(args);
      return request(Boolean(args.length), lock, calls.length);
    },
  };
  function lock() {
    doc.pointerLockElement = element;
    doc.dispatchEvent(new Event('pointerlockchange'));
  }
  const clock = fakeClock();
  let gaveUp = 0;
  const pointer = new PointerLockRequest(element, doc, { raw: true, clock, onGiveUp: () => gaveUp++, ...options });
  return { pointer, calls, doc, clock, gaveUp: () => gaveUp };
}

test('requests raw input once and ignores duplicate requests while waiting or locked', async () => {
  const { pointer, calls } = fixture(async (rawWanted, lock) => lock());
  await Promise.all([pointer.request(), pointer.request()]);
  pointer.request();
  assert.deepEqual(calls, [raw]);
  assert.equal(pointer.locked, true);
});

test('a raw-input rejection retries pointer lock without options and remembers the refusal', async () => {
  const { pointer, calls, doc } = fixture(async (rawWanted, lock) => {
    if (rawWanted) throw new DOMException('Raw movement unavailable', 'NotSupportedError');
    lock();
  });
  await pointer.request();
  assert.deepEqual(calls, [raw, []]);
  assert.equal(pointer.locked, true);
  doc.pointerLockElement = null;
  await pointer.request();
  assert.deepEqual(calls, [raw, [], []]);
});

test('a gesture refusal does not mark raw input as unsupported', async () => {
  let refuse = true;
  const { pointer, calls, clock } = fixture(async (rawWanted, lock) => {
    if (refuse) throw new DOMException('Gesture required', 'NotAllowedError');
    lock();
  });
  const done = pointer.request();
  await clock.advance(100);
  refuse = false;
  await clock.advance(200);
  await done;
  assert.deepEqual(calls.at(-1), raw);
  assert.equal(pointer.rawRefused, false);
});

test('a refusal inside the cooldown is retried until the lock succeeds', async () => {
  const { pointer, calls, clock, gaveUp } = fixture(async (rawWanted, lock, n) => {
    if (n <= 4) throw new DOMException('Exited lock too recently', 'NotAllowedError');
    lock();
  });
  const done = pointer.request();
  await clock.advance(150);
  assert.equal(pointer.locked, false);
  await clock.advance(150);
  await done;
  assert.equal(pointer.locked, true);
  assert.equal(calls.length, 5);
  assert.equal(gaveUp(), 0);
  assert.equal(pointer.pending, null);
});

test('retries stop after the window, report the failure and let the next request start again', async () => {
  const { pointer, calls, clock, gaveUp } = fixture(async () => { throw new DOMException('no', 'NotAllowedError'); });
  const done = pointer.request();
  await clock.advance(5000);
  await done;
  assert.equal(gaveUp(), 1);
  assert.equal(pointer.pending, null);
  const seen = calls.length;
  assert.ok(seen >= 4 && seen <= 2 * (2000 / 150 + 1), 'bounded: ' + seen);
  await clock.advance(5000);
  assert.equal(calls.length, seen, 'no calls after giving up');
  pointer.request();
  assert.equal(calls.length, seen + 1);
});

test('a request that never settles times out, clears pending and a later request works', async () => {
  let hang = true;
  const { pointer, calls, clock } = fixture((rawWanted, lock) => {
    if (hang) return new Promise(() => {});
    return Promise.resolve(lock());
  });
  const first = pointer.request();
  assert.equal(pointer.request(), first);
  hang = false;
  await clock.advance(1500);
  await clock.advance(1500);
  await first;
  assert.equal(pointer.pending, null);
  assert.equal(pointer.locked, true);
  assert.ok(calls.length >= 2);
});

test('an event-only request that fires nothing times out instead of blocking forever', async () => {
  const { pointer, clock, gaveUp } = fixture(() => {});
  const done = pointer.request();
  await clock.advance(10000);
  await done;
  assert.equal(pointer.pending, null);
  assert.equal(gaveUp(), 1);
  assert.equal(clock.timerCount, 0);
});

test('legacy pointer lock waits for its events and falls back on pointerlockerror', async () => {
  let finish;
  const { pointer, calls, doc } = fixture((rawWanted, lock) => { finish = lock; });
  const pending = pointer.request();
  assert.equal(pointer.request(), pending);
  doc.dispatchEvent(new Event('pointerlockerror'));
  await flush();
  assert.deepEqual(calls, [raw, []]);
  finish();
  await pending;
  assert.equal(pointer.locked, true);
});

test('legacy browsers that ignore raw options can lock on the first call', async () => {
  let finish;
  const { pointer, calls } = fixture((rawWanted, lock) => { finish = lock; });
  const pending = pointer.request();
  finish();
  await pending;
  assert.deepEqual(calls, [raw]);
});

test('disposing while a request is pending prevents any further attempt', async () => {
  const { pointer, calls, doc, clock, gaveUp } = fixture(() => {});
  const pending = pointer.request();
  pointer.dispose();
  doc.dispatchEvent(new Event('pointerlockerror'));
  await pending;
  await clock.advance(5000);
  assert.deepEqual(calls, [raw]);
  assert.equal(gaveUp(), 0);
  assert.equal(pointer.request(), undefined);
});

test('disposing during the backoff wait stops the retries', async () => {
  const { pointer, calls, clock, gaveUp } = fixture(async () => { throw new DOMException('no', 'NotAllowedError'); });
  const pending = pointer.request();
  await clock.advance(10);
  const seen = calls.length;
  pointer.dispose();
  await pending;
  await clock.advance(5000);
  assert.equal(calls.length, seen);
  assert.equal(gaveUp(), 0);
  assert.equal(clock.timerCount, 0);
});

test('retries stop when the document has lost focus', async () => {
  const { pointer, calls, doc, gaveUp } = fixture(async () => { throw new DOMException('no', 'NotAllowedError'); });
  doc.hasFocus = () => false;
  await pointer.request();
  assert.equal(calls.length, 2);
  assert.equal(gaveUp(), 1);
});

test('by default the request is a plain requestPointerLock() with no options', async () => {
  const { pointer, calls } = fixture(async (rawWanted, lock) => lock(), { raw: false });
  assert.equal(pointer.variant, null);
  await pointer.request();
  assert.deepEqual(calls, [[]]);
  assert.equal(pointer.variant, 'plain');
});

test('a plain-mode refusal never asks for raw input while retrying', async () => {
  const { pointer, calls, clock } = fixture(async (rawWanted, lock, n) => {
    if (n < 3) throw new DOMException('cooldown', 'SecurityError');
    lock();
  }, { raw: false });
  const done = pointer.request();
  await clock.advance(1000);
  await done;
  assert.deepEqual(calls, [[], [], []]);
});

test('with raw on, the lock made by the raw request is reported as raw', async () => {
  const { pointer } = fixture(async (rawWanted, lock) => lock());
  await pointer.request();
  assert.equal(pointer.variant, 'raw');
});

test('with raw on, a refused raw request falls back and reports plain', async () => {
  const { pointer } = fixture(async (rawWanted, lock) => {
    if (rawWanted) throw new DOMException('no raw', 'NotSupportedError');
    lock();
  });
  await pointer.request();
  assert.equal(pointer.variant, 'plain');
});

test('onRefused reports a refused raw attempt once, then the plain lock succeeds', async () => {
  const seen = [];
  const { pointer } = fixture(async (rawWanted, lock) => {
    if (rawWanted) throw new DOMException('Raw movement unavailable', 'NotSupportedError');
    lock();
  }, { onRefused: info => seen.push(info) });
  await pointer.request();
  assert.deepEqual(seen, [{ name: 'NotSupportedError', message: 'Raw movement unavailable', variant: 'raw' }]);
});

test('onRefused reports each refused plain attempt with the plain variant', async () => {
  const seen = [];
  const { pointer, clock } = fixture(async (rawWanted, lock, n) => {
    if (n <= 2) throw new DOMException('Not allowed', 'SecurityError');
    lock();
  }, { raw: false, onRefused: info => seen.push(info) });
  const done = pointer.request();
  await clock.advance(400);
  await done;
  assert.equal(pointer.locked, true);
  assert.deepEqual(seen.map(info => [info.name, info.variant]), [['SecurityError', 'plain'], ['SecurityError', 'plain']]);
});

test('a refusal that settles after dispose is not reported', async () => {
  const seen = [];
  let fail;
  const { pointer } = fixture(() => new Promise((resolve, reject) => { fail = reject; }), { onRefused: info => seen.push(info) });
  const done = pointer.request();
  await flush();
  pointer.dispose();
  fail(new DOMException('late', 'NotAllowedError'));
  await done;
  assert.deepEqual(seen, []);
});

test('an onRefused that throws does not stop the retry', async () => {
  const { pointer, clock } = fixture(async (rawWanted, lock, n) => {
    if (n <= 2) throw new DOMException('Exited lock too recently', 'NotAllowedError');
    lock();
  }, { onRefused: () => { throw new Error('log bug'); } });
  const done = pointer.request();
  await clock.advance(400);
  await done;
  assert.equal(pointer.locked, true);
});
