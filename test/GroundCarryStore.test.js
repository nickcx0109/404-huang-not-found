import test from 'node:test';
import assert from 'node:assert/strict';
import { GroundCarryStore } from '../web/js/level/GroundCarryStore.js';
import { GroundMemory } from '../web/js/pickups/GroundMemory.js';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: key => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: key => { items.delete(key); },
    size: () => items.size,
  };
}

const saved = new GroundMemory({ ch3_1f: [{ id: 'med_1', item: null }] });

test('GroundCarryStore hands the memory out once, on the level it was saved for', () => {
  const storage = memoryStorage();
  assert.equal(new GroundCarryStore(storage).save('ch3_2f', saved.toJSON()), true);
  const taken = new GroundCarryStore(storage).take('ch3_2f');
  assert.ok(taken instanceof GroundMemory);
  assert.deepEqual(taken.toJSON(), saved.toJSON());
  assert.equal(new GroundCarryStore(storage).take('ch3_2f'), null, 'taken once');
  assert.equal(storage.size(), 0);
});

test('GroundCarryStore forgets a memory meant for another level', () => {
  const storage = memoryStorage();
  const store = new GroundCarryStore(storage);
  store.save('ch3_2f', saved.toJSON());
  assert.equal(store.take('ch3'), null);
  assert.equal(store.take('ch3_2f'), null, 'it is gone either way');
});

test('GroundCarryStore never throws on missing or broken storage', () => {
  const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
  assert.equal(new GroundCarryStore(broken).save('a', saved.toJSON()), false);
  assert.equal(new GroundCarryStore(broken).take('a'), null);
  assert.equal(new GroundCarryStore(null).take('a'), null);
  const junk = memoryStorage();
  junk.setItem(GroundCarryStore.KEY, '{not json');
  assert.equal(new GroundCarryStore(junk).take('a'), null);
});
