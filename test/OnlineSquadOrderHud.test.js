import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { ActionForwarder } from '../web/js/net/ActionForwarder.js';
import { FireCadence } from '../web/js/net/FireCadence.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { RemoteLoadout } from '../web/js/net/RemoteLoadout.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { SquadOrderLine } from '../web/js/ui/hud/logic/SquadOrderLine.js';

/** A page in a room with one AI seat (p2); `players()` gives the snapshot's player records, over a full default. */
function onlinePage(players) {
  const room = { t: 'room', code: 'AB2C', you: 'p1', level: 'ch2', state: 'playing',
    players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }] };
  const view = new NetworkedSession({ you: 'p1', room });
  const base = { x: 1, y: 0, z: 2, yaw: 0, pitch: 0, health: 80, downed: false, alive: true, weapon: 'pistol', ammo: 9,
    reserve: null, maxHealth: 100, magazine: 12, reloading: false, slots: [], slot: 0, healing: false, offer: null, action: null };
  const snap = time => ({ t: 'snapshot', tick: time, time, ack: 0, state: 'playing', wave: 1, kills: 0,
    players: players().map(p => ({ ...base, ...p })), enemies: [], goal: 'X', objective: null, breakSeconds: 0 });
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: a => a, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) });
  return { view, snap, status };
}

test('online, the HUD line shows hold while the snapshots say so and follow for a moment after (G79)', () => {
  let aiOrder;
  const { view, snap, status } = onlinePage(() => [{ id: 'p1' }, aiOrder ? { id: 'p2', order: aiOrder } : { id: 'p2' }]);
  const line = new SquadOrderLine();
  view.applySnapshot(snap(100));
  assert.equal(status.read(view).mates[0].order, null);
  assert.equal(line.update(status.mates, 0.1).key, null, 'never ordered: nothing shows');
  aiOrder = 'hold';
  view.applySnapshot(snap(150));
  assert.equal(status.read(view).mates[0].order, 'hold');
  assert.equal(line.update(status.mates, 0.1).key, 'squad.order.hold');
  aiOrder = 'follow';
  view.applySnapshot(snap(200));
  assert.equal(line.update(status.read(view).mates, 0.1).key, 'squad.order.follow');
  assert.equal(line.update(status.read(view).mates, SquadOrderLine.FOLLOW_SECONDS).key, null);
});

test('online, G becomes an order action, only while the player can act', () => {
  const events = new EventBus();
  const sent = [];
  const client = { action: kind => (sent.push(kind), true) };
  let downed = false;
  const { view, snap } = onlinePage(() => [{ id: 'p1', downed }, { id: 'p2' }]);
  view.applySnapshot(snap(100));
  const loadout = new RemoteLoadout(WeaponSpecs.standard());
  const forwarder = new ActionForwarder({ events, client, ownerId: 'p1', loadout, cadence: new FireCadence(), view, now: () => 0 });
  events.emit(EVENTS.SQUAD_ORDER_REQUESTED, { ownerId: 'p1' });
  events.emit(EVENTS.SQUAD_ORDER_REQUESTED, { ownerId: 'p2' });
  assert.deepEqual(sent, ['order']);
  downed = true;
  view.applySnapshot(snap(150));
  events.emit(EVENTS.SQUAD_ORDER_REQUESTED, { ownerId: 'p1' });
  assert.deepEqual(sent, ['order'], 'not while down');
  forwarder.dispose();
});
