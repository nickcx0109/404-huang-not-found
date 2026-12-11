import assert from 'node:assert/strict';
import test from 'node:test';
import { PointerLockRequest } from '../web/js/player/PointerLockRequest.js';

const raw = [{ unadjustedMovement: true }];

function fixture(request) {
  const doc = Object.assign(new EventTarget(), { pointerLockElement: null });
  const calls = [];
  const element = {
    requestPointerLock(...args) {
      calls.push(args);
      return request(Boolean(args.length), lock);
    },
  };
  function lock() {
    doc.pointerLockElement = element;
    doc.dispatchEvent(new Event('pointerlockchange'));
  }
  return { pointer: new PointerLockRequest(element, doc), calls, doc };
}

test('requests raw input once and ignores duplicate requests while waiting or locked', async () => {
  const { pointer, calls } = fixture(async (rawWanted, lock) => lock());
  await Promise.all([pointer.request(), pointer.request()]);
  pointer.request();
  assert.deepEqual(calls, [raw]);
  assert.equal(pointer.locked, true);
});

test('a raw-input rejection retries pointer lock without options', async () => {
  const { pointer, calls } = fixture(async (rawWanted, lock) => {
    if (rawWanted) throw new DOMException('Raw movement unavailable', 'NotSupportedError');
    lock();
  });
  await pointer.request();
  assert.deepEqual(calls, [raw, []]);
  assert.equal(pointer.locked, true);
});

test('a synchronous failure falls back and a second refusal lets the next click retry', async () => {
  const { pointer, calls } = fixture(rawWanted => {
    if (rawWanted) throw new TypeError('Options unsupported');
    return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
  });
  await pointer.request();
  await pointer.request();
  assert.deepEqual(calls, [raw, [], raw, []]);
  assert.equal(pointer.locked, false);
});

test('legacy pointer lock waits for its events and falls back on pointerlockerror', async () => {
  let finish;
  const { pointer, calls, doc } = fixture((rawWanted, lock) => { finish = lock; });
  const pending = pointer.request();
  assert.equal(pointer.request(), pending);
  doc.dispatchEvent(new Event('pointerlockerror'));
  await new Promise(resolve => setImmediate(resolve));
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

test('disposing while a legacy request is pending prevents a fallback', async () => {
  const { pointer, calls, doc } = fixture(() => {});
  const pending = pointer.request();
  pointer.dispose();
  doc.dispatchEvent(new Event('pointerlockerror'));
  await pending;
  assert.deepEqual(calls, [raw]);
});
