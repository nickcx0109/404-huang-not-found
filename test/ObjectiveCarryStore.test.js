import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectiveCarryStore } from '../web/js/level/ObjectiveCarryStore.js';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: key => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: key => { items.delete(key); },
    size: () => items.size,
  };
}

test('ObjectiveCarryStore hands the state out once, on the level it was saved for', () => {
  const storage = memoryStorage();
  const store = new ObjectiveCarryStore(storage);
  const state = { type: 'fuel', version: 1, delivered: ['fuel_01'] };
  assert.equal(store.save('ch3_2f', state), true);
  assert.deepEqual(new ObjectiveCarryStore(storage).take('ch3_2f'), state);
  assert.equal(store.take('ch3_2f'), null, 'taken once');
  assert.equal(storage.size(), 0);
});

test('ObjectiveCarryStore forgets a state meant for another level', () => {
  const storage = memoryStorage();
  const store = new ObjectiveCarryStore(storage);
  store.save('ch3_2f', { type: 'fuel' });
  assert.equal(store.take('ch3'), null);
  assert.equal(store.take('ch3_2f'), null, 'it is gone either way');
});

test('ObjectiveCarryStore never throws on missing or broken storage', () => {
  assert.equal(new ObjectiveCarryStore(null).save('ch3', { a: 1 }), false);
  assert.equal(new ObjectiveCarryStore(null).take('ch3'), null);
  const broken = memoryStorage();
  broken.setItem(ObjectiveCarryStore.KEY, '{not json');
  assert.equal(new ObjectiveCarryStore(broken).take('ch3'), null);
  for (const state of ['text', 7, ['a'], null]) {
    const storage = memoryStorage();
    storage.setItem(ObjectiveCarryStore.KEY, JSON.stringify({ level: 'ch3', state }));
    assert.equal(new ObjectiveCarryStore(storage).take('ch3'), null);
  }
  const full = { getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => {} };
  assert.equal(new ObjectiveCarryStore(full).save('ch3', {}), false);
});
