import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterTicket, CHAPTER_TICKET_KEY } from '../web/js/level/ChapterTicket.js';



function memoryStore(entries = []) {
  const map = new Map(entries);
  return {
    map,
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: key => map.delete(key),
  };
}

test('a chapter ticket is good once, for its own level, while it is fresh', () => {
  let now = 1_000_000;
  const store = memoryStore();
  const tickets = new ChapterTicket(store, { now: () => now });
  assert.equal(tickets.take('ch1'), false, 'nothing was chosen');
  assert.equal(tickets.issue('ch1'), true);
  assert.equal(tickets.take('ch1'), true);
  assert.equal(tickets.take('ch1'), false, 'a reload does not start the chapter again');
  tickets.issue('ch1');
  assert.equal(tickets.take('ch2'), false, 'a ticket for another level is not honoured');
  assert.equal(store.map.has(CHAPTER_TICKET_KEY), false, 'and is thrown away');
  tickets.issue('ch3');
  now += 16 * 60 * 1000;
  assert.equal(tickets.take('ch3'), false, 'an old ticket is forgotten');
  store.map.set(CHAPTER_TICKET_KEY, '{broken');
  assert.equal(tickets.take('ch1'), false);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} };
  assert.equal(new ChapterTicket(blocked).issue('ch1'), false);
  assert.equal(new ChapterTicket(blocked).take('ch1'), false);
  assert.equal(new ChapterTicket(null).issue('ch1'), false);
});
