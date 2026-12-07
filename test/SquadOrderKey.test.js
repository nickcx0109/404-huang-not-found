import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { SquadOrderKey } from '../web/js/player/SquadOrderKey.js';

function rig() {
  const listeners = [];
  const target = {
    addEventListener: (type, listener) => listeners.push([type, listener]),
    removeEventListener: (type, listener) => { const i = listeners.findIndex(entry => entry[1] === listener); if (i >= 0) listeners.splice(i, 1); },
  };
  const controller = { locked: true };
  const events = new EventBus();
  const seen = [];
  events.on(EVENTS.SQUAD_ORDER_REQUESTED, detail => seen.push(detail));
  const key = new SquadOrderKey(target, controller, events, 'player-local');
  const press = (code, extra = {}) => { for (const [type, listener] of [...listeners]) if (type === 'keydown') listener({ code, repeat: false, ...extra }); };
  return { key, controller, seen, press, listeners };
}

test('G while the mouse is locked asks for an order change, once per press', () => {
  const { press, seen } = rig();
  press('KeyG');
  assert.deepEqual(seen, [{ ownerId: 'player-local' }]);
  press('KeyG', { repeat: true });
  assert.equal(seen.length, 1, 'holding the key does not repeat it');
});

test('other keys, and G with the mouse free, do nothing', () => {
  const { press, seen, controller } = rig();
  press('KeyF');
  press('KeyE');
  controller.locked = false;
  press('KeyG');
  assert.deepEqual(seen, []);
});

test('standard() makes G, T and V, each sending its own request while the mouse is locked (G81)', () => {
  const listeners = [];
  const target = {
    addEventListener: (type, listener) => listeners.push([type, listener]),
    removeEventListener: (type, listener) => { const i = listeners.findIndex(entry => entry[1] === listener); if (i >= 0) listeners.splice(i, 1); },
  };
  const controller = { locked: true };
  const events = new EventBus();
  const seen = [];
  for (const name of ['SQUAD_ORDER_REQUESTED', 'SQUAD_ADDRESSEE_REQUESTED', 'SQUAD_POINT_REQUESTED']) {
    events.on(EVENTS[name], detail => seen.push([name, detail.ownerId]));
  }
  const keys = SquadOrderKey.standard(target, controller, events, 'me');
  assert.deepEqual(keys.map(key => key.code), ['KeyG', 'KeyT', 'KeyV']);
  const press = code => { for (const [type, listener] of [...listeners]) if (type === 'keydown') listener({ code, repeat: false }); };
  press('KeyT');
  press('KeyV');
  press('KeyG');
  press('KeyR');
  assert.deepEqual(seen, [['SQUAD_ADDRESSEE_REQUESTED', 'me'], ['SQUAD_POINT_REQUESTED', 'me'], ['SQUAD_ORDER_REQUESTED', 'me']]);
  controller.locked = false;
  press('KeyV');
  assert.equal(seen.length, 3, 'not with the mouse free');
  for (const key of keys) key.dispose();
  assert.equal(listeners.length, 0);
});

test('dispose takes the listener away', () => {
  const { press, seen, key, listeners } = rig();
  key.dispose();
  assert.equal(listeners.length, 0);
  press('KeyG');
  assert.deepEqual(seen, []);
});
