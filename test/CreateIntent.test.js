import test from 'node:test';
import assert from 'node:assert/strict';
import { CreateIntent, CREATE_INTENT_KEY } from '../web/js/net/CreateIntent.js';

function fakeStorage() {
  const map = new Map();
  return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
}

test('a saved intent is pending for its own level only', () => {
  const intent = new CreateIntent(fakeStorage());
  intent.save('ch2');
  assert.equal(intent.pending('ch2'), true);
  assert.equal(intent.pending('ch1'), false);
});

test('take for another level reports false and still clears the intent', () => {
  const intent = new CreateIntent(fakeStorage());
  intent.save('ch2');
  assert.equal(intent.take('ch1'), false);
  assert.equal(intent.pending('ch2'), false);
});

test('take for the saved level reports true once', () => {
  const storage = fakeStorage();
  const intent = new CreateIntent(storage);
  intent.save('ch2');
  assert.equal(storage.map.get(CREATE_INTENT_KEY), 'ch2');
  assert.equal(intent.take('ch2'), true);
  assert.equal(intent.take('ch2'), false);
});

test('without storage nothing throws and nothing is pending', () => {
  const intent = new CreateIntent(null);
  intent.save('ch2');
  assert.equal(intent.pending('ch2'), false);
  assert.equal(intent.take('ch2'), false);
});

test('a storage that throws is treated as empty', () => {
  const boom = () => { throw new Error('denied'); };
  const intent = new CreateIntent({ getItem: boom, setItem: boom, removeItem: boom });
  assert.doesNotThrow(() => intent.save('ch2'));
  assert.equal(intent.pending('ch2'), false);
  assert.equal(intent.take('ch2'), false);
});
