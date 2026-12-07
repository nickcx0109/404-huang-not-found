import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession, seatPlayer } from '../web/js/game/createSession.js';
import { RemoteController } from '../web/js/seat/RemoteController.js';
import { LocalSeatLink } from '../web/js/bots/LocalSeatLink.js';
import { EVENTS } from '../web/js/game/events.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const plain = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speedMultiplier: 1 });

function setup() {
  const session = createSession(ch2, { players: [{ id: 'player-local', controller: plain() }] });
  const controllers = new Map();
  const controller = new RemoteController({ x: 1, z: 1, yaw: 0 }, { now: 0 });
  controllers.set('p2', controller);
  seatPlayer(session.context, session.context.events, { id: 'p2', name: 'AI 1', controller });
  controller.attach(session, 'p2');
  const clock = { ms: 100 };
  const link = new LocalSeatLink({ session, controllers, now: () => clock.ms });
  const seen = [];
  for (const name of [EVENTS.RELOAD_REQUESTED, EVENTS.FIRE_REQUESTED]) session.context.events.on(name, e => seen.push([name, e.ownerId]));
  return { session, controllers, controller, link, clock, seen };
}

test('input goes to the seat controller with the link clock', () => {
  const { controllers, link, clock } = setup();
  const calls = [];
  controllers.set('fake', { accept: (message, now) => calls.push([message, now]) });
  link.input('fake', { t: 'input', seq: 1 });
  assert.deepEqual(calls, [[{ t: 'input', seq: 1 }, clock.ms]]);
  assert.equal(link.now(), 100);
});

test('actions reach the session through the shared registry', () => {
  const { session, link, seen } = setup();
  link.action('p2', { t: 'action', kind: 'reload' });
  assert.deepEqual(seen, [[EVENTS.RELOAD_REQUESTED, 'p2']]);
  link.action('p2', { t: 'action', kind: 'fire', at: 999 });
  assert.deepEqual(seen[1], [EVENTS.FIRE_REQUESTED, 'p2']);
  const holds = [];
  const hold = session.revives.hold.bind(session.revives);
  session.revives.hold = (id, on) => { holds.push([id, on]); return hold(id, on); };
  link.action('p2', { t: 'action', kind: 'revive', holding: true });
  assert.deepEqual(holds, [['p2', true]]);
  assert.doesNotThrow(() => link.action('p2', { t: 'action', kind: 'interact', holding: true }));
});

test('PRESENT runs the shot at once', () => {
  let shot = 0;
  LocalSeatLink.PRESENT.run([], 5, 6, () => { shot++; });
  assert.equal(shot, 1);
});

test('an unknown seat or a disposed session does nothing', () => {
  const { session, link, seen } = setup();
  link.input('nobody', { t: 'input' });
  link.action('nobody', { t: 'action', kind: 'reload' });
  assert.deepEqual(seen, []);
  session.dispose();
  link.action('p2', { t: 'action', kind: 'reload' });
  assert.deepEqual(seen, []);
});
