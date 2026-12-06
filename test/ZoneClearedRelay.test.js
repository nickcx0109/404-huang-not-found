import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { EventRelay, standardRelayedEvents } from '../server/game/EventRelay.js';
import { NetEventTranslator } from '../web/js/net/NetEventTranslator.js';

test('the server relays a cleared zone as plain data', () => {
  const sent = [];
  const events = new EventBus();
  new EventRelay().attach(events, message => sent.push(message));
  events.emit(EVENTS.ZONE_CLEARED, { zoneId: 'camp', index: 0, extra: { live: 'object' } });
  assert.deepEqual(sent, [{ t: 'event', name: EVENTS.ZONE_CLEARED, detail: { zoneId: 'camp', index: 0 } }]);
  assert.ok(standardRelayedEvents().some(event => event.name === EVENTS.ZONE_CLEARED));
});

test('an online client publishes it again under the same name for the HUD', () => {
  const events = new EventBus();
  const seen = [];
  events.on(EVENTS.ZONE_CLEARED, detail => seen.push(detail));
  const translator = new NetEventTranslator(events, {}, 'me');
  assert.equal(translator.translate(EVENTS.ZONE_CLEARED, { zoneId: 'bend', index: 1 }), EVENTS.ZONE_CLEARED);
  assert.deepEqual(seen, [{ zoneId: 'bend', index: 1 }]);
});
