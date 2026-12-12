import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { DownedHelp } from '../web/js/game/DownedHelp.js';
import { EVENTS } from '../web/js/game/events.js';

function fixture() {
  const events = new EventBus();
  const shouts = [];
  events.on(EVENTS.PLAYER_SHOUTED_HELP, detail => shouts.push(detail));
  const a = { id: 'p1', downed: true, position: { x: 5, z: -3 } };
  const b = { id: 'p2', downed: true, position: { x: -8, z: 1 } };
  const session = { context: { events, time: 0 }, canMove: true, disposed: false,
    playerById: id => [a, b].find(player => player.id === id) };
  return { a, b, session, shouts, help: new DownedHelp(session) };
}

test('a seated player can shout only while downed in an active session', () => {
  const { a, help, session, shouts } = fixture();
  assert.equal(help.request('missing'), false);
  a.downed = false;
  assert.equal(help.request(a.id), false);
  a.downed = true;
  session.canMove = false;
  assert.equal(help.request(a.id), false);
  session.canMove = true;
  session.disposed = true;
  assert.equal(help.request(a.id), false);
  session.disposed = false;
  assert.equal(help.request(a.id), true);
  assert.deepEqual(shouts, [{ ownerId: a.id, x: 5, z: -3 }]);
});

test('each downed player gets a separate three-second cooldown', () => {
  const { a, b, help, session, shouts } = fixture();
  assert.equal(help.request(a.id), true);
  session.context.time = 2.99;
  assert.equal(help.request(a.id), false);
  assert.equal(help.request(b.id), true);
  session.context.time = 3;
  assert.equal(help.request(a.id), true);
  assert.equal(help.request(b.id), false);
  assert.deepEqual(shouts.map(shout => shout.ownerId), [a.id, b.id, a.id]);
});
