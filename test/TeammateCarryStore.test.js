import test from 'node:test';
import assert from 'node:assert/strict';
import { CarryOverState } from '../web/js/game/CarryOverState.js';
import { TeammateCarryStore } from '../web/js/level/TeammateCarryStore.js';
import { PartyCarryStore } from '../web/js/level/PartyCarryStore.js';
import { travelTo } from '../web/js/level/travelTo.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ChapterProgression } from '../web/js/level/ChapterProgression.js';
import { ChapterAdvance } from '../web/js/level/ChapterAdvance.js';
import { CarryOverStore } from '../web/js/level/CarryOverStore.js';

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

const state = (health, id = 'rifle') => new CarryOverState({ health, slot: 0, slots: [{ id, state: { ammo: 3 } }] });

test('save and take round-trip the states, keeping the places of those who carry nothing', () => {
  const storage = new MemoryStorage();
  const store = new TeammateCarryStore(storage);
  assert.equal(store.save('ch2', [state(40), null]), true);
  const taken = store.take('ch2');
  assert.equal(taken.length, 2);
  assert.deepEqual(taken[0].toJSON(), state(40).toJSON());
  assert.equal(taken[1], null);
  assert.equal(store.take('ch2'), null, 'handed out once');
});

test('states for another level are not handed out, and are forgotten', () => {
  const storage = new MemoryStorage();
  const store = new TeammateCarryStore(storage);
  store.save('ch2', [state(40)]);
  assert.equal(store.take('ch3'), null);
  assert.equal(storage.getItem(TeammateCarryStore.KEY), null);
});

test('broken data, missing or throwing storage never throw', () => {
  const storage = new MemoryStorage();
  const store = new TeammateCarryStore(storage);
  for (const text of ['{', 'null', '[]', '{"level":"ch2","states":5}', '{"level":"ch2","states":[{"version":99}]}']) {
    storage.setItem(TeammateCarryStore.KEY, text);
    assert.equal(store.take('ch2'), null, text);
  }
  const none = new TeammateCarryStore(null);
  assert.equal(none.save('ch2', [null]), false);
  assert.equal(none.take('ch2'), null);
  const full = new TeammateCarryStore({ setItem() { throw new Error('quota'); }, getItem() { throw new Error('x'); }, removeItem() {} });
  assert.equal(full.save('ch2', [null]), false);
  assert.equal(full.take('ch2'), null);
});

test('PartyCarryStore writes the teammates and the person; a failing capture still saves the person', () => {
  const saved = [];
  const person = { save: (level, s) => { saved.push(['person', level, s]); return true; } };
  const mates = { save: (level, s) => { saved.push(['mates', level, s]); return true; } };
  const party = new PartyCarryStore(person, mates, () => [state(40)]);
  assert.equal(party.save('ch2', { health: 60 }), true);
  assert.deepEqual(saved.map(entry => entry[0]), ['mates', 'person']);
  saved.length = 0;
  const broken = new PartyCarryStore(person, mates, () => { throw new Error('no squad'); });
  assert.equal(broken.save('ch2', { health: 60 }), true);
  assert.deepEqual(saved.map(entry => entry[0]), ['person']);
  saved.length = 0;
  new PartyCarryStore(person, mates, () => []).save('ch2', { health: 60 });
  assert.deepEqual(saved.map(entry => entry[0]), ['person'], 'no teammates, nothing for them');
});

test('travelTo saves the teammates beside the person for the target level', () => {
  const storage = new MemoryStorage();
  const before = { window: globalThis.window, sessionStorage: Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage') };
  globalThis.window = { location: { search: '?level=ch3&play=1' } };
  Object.defineProperty(globalThis, 'sessionStorage', { value: storage, configurable: true });
  try {
    const app = { mode: { carryOver: () => state(70), objectiveCarry: () => null, teammateCarry: () => [state(40), null] } };
    travelTo(app, 'ch3_2f', 'ch3');
    assert.match(globalThis.window.location.search, /level=ch3_2f/);
    assert.deepEqual(new TeammateCarryStore(storage).take('ch3_2f').map(s => s?.health ?? null), [40, null]);
    assert.equal(new CarryOverStore(storage).take('ch3_2f').health, 70);
    travelTo({ mode: { carryOver: () => state(70), teammateCarry: () => null } }, 'ch3_2f', 'ch3');
    assert.equal(new TeammateCarryStore(storage).take('ch3_2f'), null, 'a mode without teammates saves none');
    travelTo({ mode: { carryOver: () => null } }, 'ch3_2f', 'ch3');
  } finally {
    globalThis.window = before.window;
    if (before.sessionStorage) Object.defineProperty(globalThis, 'sessionStorage', before.sessionStorage);
    else delete globalThis.sessionStorage;
    if (before.window === undefined) delete globalThis.window;
  }
});

test('winning a chapter saves the teammates and the person under the next chapter\'s first level', async () => {
  const storage = new MemoryStorage();
  const events = new EventBus();
  const entered = [];
  const store = new PartyCarryStore(new CarryOverStore(storage), new TeammateCarryStore(storage), () => [state(30)]);
  const advance = new ChapterAdvance({
    events, level: 'ch1', progression: new ChapterProgression(),
    launcher: { enter: chapter => { entered.push(chapter.level); return 'level'; } },
    store, capture: () => state(80),
  });
  events.emit(EVENTS.VICTORY, {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(entered.length, 1);
  assert.equal(new TeammateCarryStore(storage).take(entered[0])[0].health, 30);
  assert.equal(new CarryOverStore(storage).take(entered[0]).health, 80);
  advance.dispose();
});

test('winning a chapter while the person is down still saves the teammates who stand', async () => {
  const storage = new MemoryStorage();
  const events = new EventBus();
  const store = new PartyCarryStore(new CarryOverStore(storage), new TeammateCarryStore(storage), () => [state(30), null]);
  const advance = new ChapterAdvance({
    events, level: 'ch2', progression: new ChapterProgression(),
    launcher: { enter: () => 'level' }, store,
    // a downed person has no health to carry (CarryOverState refuses it)
    capture: () => new CarryOverState({ health: 0 }),
  });
  assert.equal(await advance.advance(), 'level');
  assert.deepEqual(new TeammateCarryStore(storage).take('ch3').map(s => s?.health ?? null), [30, null]);
  assert.equal(new CarryOverStore(storage).take('ch3'), null, 'the person starts the chapter fresh');
  advance.dispose();
});

test('PartyCarryStore saves only the teammates when the person carries nothing', () => {
  const saved = [];
  const person = { save: (level, s) => { saved.push(['person', level, s]); return true; } };
  const mates = { save: (level, s) => { saved.push(['mates', level, s]); return true; } };
  assert.equal(new PartyCarryStore(person, mates, () => [state(40)]).save('ch3', null), false);
  assert.deepEqual(saved.map(entry => entry[0]), ['mates']);
});
