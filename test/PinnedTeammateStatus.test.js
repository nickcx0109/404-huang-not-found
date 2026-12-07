import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';

const body = (id, extra = {}) => ({ id, name: id, position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
  damageable: { health: 80, maxHealth: 100, alive: true }, weapons: { current: null, weapons: [], index: -1 }, ...extra });
const sessionOf = players => ({ state: 'playing', wave: 1, canMove: true, context: { time: 0, enemies: [], players } });

test('PlayerStatus names the pinned teammates and never the local player', () => {
  const players = [body('me', { pinned: true }), body('ann', { pinned: true }), body('bo'), body('cy', { pinned: true })];
  const status = new PlayerStatus().read(sessionOf(players), 'me');
  assert.equal(status.pinned, true, 'your own line is unchanged');
  assert.deepEqual(status.pinnedMates, ['ANN', 'CY']);
  assert.deepEqual(status.mates.map(mate => mate.pinned), [true, false, true]);
});

test('PlayerStatus drops a teammate from the list when freed or downed, and is empty without teammates', () => {
  const players = [body('me'), body('ann', { pinned: true })];
  const status = new PlayerStatus().read(sessionOf(players), 'me');
  assert.deepEqual(status.pinnedMates, ['ANN']);
  players[1].downed = true;
  assert.deepEqual(status.read(sessionOf(players), 'me').pinnedMates, [], 'down: the downed UI takes over');
  players[1].downed = false;
  players[1].pinned = false;
  assert.deepEqual(status.read(sessionOf(players), 'me').pinnedMates, [], 'freed');
  assert.deepEqual(new PlayerStatus().read(sessionOf([body('me', { pinned: true })]), 'me').pinnedMates, [], 'alone');
  assert.deepEqual(new PlayerStatus().pinnedMates, []);
});

const room = { t: 'room', code: 'AB2C', you: 'p1', level: 'ch2', state: 'playing',
  players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }, { id: 'p3', name: 'Cy' }] };
const snapPlayer = (id, extra = {}) => ({ id, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, health: 80, maxHealth: 100, downed: false, alive: true,
  weapon: null, ammo: null, reserve: null, magazine: 0, reloading: false, slots: [], slot: 0, healing: false, offer: null, action: null, ...extra });
const snapshot = (time, players) => ({ t: 'snapshot', tick: time, time, ack: 0, state: 'playing', wave: 1, kills: 0, players, enemies: [], goal: 'X', breakSeconds: 0 });
const newStatus = () => new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false, specOf: () => null });

test('SnapshotStatus lists the teammates the snapshot says are pinned, by roster name', () => {
  const view = new NetworkedSession({ you: 'p1', room });
  view.applySnapshot(snapshot(100, [snapPlayer('p1', { pinned: true }), snapPlayer('p2', { pinned: true }), snapPlayer('p3', { pinned: true, downed: true })]));
  const status = newStatus().read(view, 'p1');
  assert.equal(status.pinned, true);
  assert.deepEqual(status.pinnedMates, ['BO'], 'not yourself, not a downed teammate');
  assert.deepEqual(status.mates.map(mate => mate.pinned), [true, true]);
});

test('SnapshotStatus: the line goes away when a later snapshot frees the teammate', () => {
  const view = new NetworkedSession({ you: 'p3', room: { ...room, you: 'p3' } });
  view.applySnapshot(snapshot(100, [snapPlayer('p1', { pinned: true }), snapPlayer('p2', { pinned: true }), snapPlayer('p3')]));
  const status = newStatus().read(view, 'p3');
  assert.deepEqual(status.pinnedMates, ['ANN', 'BO'], 'several at once, in roster order');
  view.applySnapshot(snapshot(200, [snapPlayer('p1'), snapPlayer('p2', { pinned: true }), snapPlayer('p3')]));
  assert.deepEqual(status.read(view, 'p3').pinnedMates, ['BO']);
  view.applySnapshot(snapshot(300, [snapPlayer('p1'), snapPlayer('p2'), snapPlayer('p3')]));
  assert.deepEqual(status.read(view, 'p3').pinnedMates, []);
});
