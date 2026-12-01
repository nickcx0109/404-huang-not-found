import test from 'node:test';
import assert from 'node:assert/strict';
import { NetClient } from '../web/js/net/NetClient.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { parseServerMessage, CLIENT_MESSAGES } from '../web/js/net/protocol.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { assignHeroes } from '../web/js/play/heroMotion.js';
import { teamErrorText } from '../web/js/net/teamErrors.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { FakeTime, socketFactory } from './helpers/netFakes.js';

const room = (extra = {}) => ({ t: 'room', code: 'AB2C', you: 'p2', host: 'p1', level: 'ch2', state: 'lobby',
  players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }], ...extra });
const snapshot = { t: 'snapshot', tick: 1, time: 10, ack: -1, state: 'playing', wave: 1, kills: 0, players: [], enemies: [] };

test('the client sends pick and accepts a roster that names heroes', () => {
  const time = new FakeTime(10_000);
  const factory = socketFactory();
  const client = new NetClient({ url: 'ws://localhost:8787', createSocket: factory.create, now: time.now, timers: time.timers });
  client.connect();
  factory.last.open();
  assert.equal(client.pick('B'), true);
  assert.deepEqual(factory.last.messages.filter(message => message.t !== 'ping').at(-1), { t: CLIENT_MESSAGES.PICK, hero: 'B' });

  const picking = room({ state: 'picking', players: [{ id: 'p1', name: 'Ann', hero: 'C' }, { id: 'p2', name: 'Bo' }] });
  assert.deepEqual(parseServerMessage(JSON.stringify(picking)), picking);
  assert.equal(parseServerMessage(JSON.stringify(room({ players: [{ id: 'p2', name: 'Bo', hero: 7 }] }))), null, 'a hero is a string');
  const i18n = new I18n();
  assert.equal(teamErrorText('hero-taken', i18n), '這個角色剛被選走了，換一位。');
  i18n.setLocale('en');
  assert.equal(teamErrorText('hero-taken', i18n), 'Someone just took that hero. Choose another.');
});

test('NetworkedSession: lobby, hero select, starting, then the game', () => {
  const view = new NetworkedSession({ you: 'p2', room: room() });
  assert.equal(view.state, 'team-lobby');
  assert.equal(view.heroOf('p1'), null);
  view.starting = true;
  assert.equal(view.state, 'starting', 'the host pressed start and waits for the server');
  view.applyRoom(room({ state: 'picking', players: [{ id: 'p1', name: 'Ann', hero: 'C' }, { id: 'p2', name: 'Bo' }] }));
  assert.equal(view.state, 'hero-select', 'the room\'s word comes before the local guess');
  assert.equal(view.canMove, false);
  assert.deepEqual([view.heroOf('p1'), view.heroOf('p2')], ['C', null]);
  view.applyRoom(room({ state: 'playing', players: [{ id: 'p1', name: 'Ann', hero: 'C' }, { id: 'p2', name: 'Bo', hero: 'A' }] }));
  assert.equal(view.state, 'starting', 'everyone has picked; no snapshot yet');
  view.applySnapshot(snapshot);
  assert.equal(view.state, 'playing');
  assert.equal(view.heroOf('p2'), 'A', 'the picks stay known during the game');
  view.applyRoom(room({ state: 'playing', players: [{ id: 'p2', name: 'Bo', hero: 'A' }] }));
  assert.equal(view.heroOf('p1'), null, 'a player who left has no hero');

  const guest = new NetworkedSession({ you: 'p2', room: room({ state: 'playing' }) });
  assert.equal(guest.state, 'starting', 'a guest whose host started sees the game coming, not the lobby');
});

test('SnapshotStatus carries the picks to the HUD: my hero, the roster and my teammates', () => {
  const view = new NetworkedSession({ you: 'p2',
    room: room({ state: 'picking', players: [{ id: 'p1', name: 'Ann', hero: 'C' }, { id: 'p2', name: 'Bo' }] }) });
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) });
  let read = status.read(view);
  assert.equal(read.state, 'hero-select');
  assert.equal(read.hero, null);
  assert.deepEqual(read.roster.map(player => [player.id, player.hero, player.you]), [['p1', 'C', false], ['p2', null, true]]);
  view.applyRoom(room({ state: 'playing', players: [{ id: 'p1', name: 'Ann', hero: 'C' }, { id: 'p2', name: 'Bo', hero: 'B' }] }));
  const body = id => ({ id, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, health: 100, downed: false, alive: true, weapon: 'pistol', ammo: 12, reserve: null });
  view.applySnapshot({ ...snapshot, players: [body('p1'), body('p2')] });
  read = status.read(view);
  assert.equal(read.hero, 'B');
  assert.deepEqual(read.mates.map(mate => [mate.id, mate.hero]), [['p1', 'C']]);
});

test('teammates wear the hero they picked; without picks the seats decide, as before', () => {
  const picked = assignHeroes([{ id: 'p1', hero: 'C' }, { id: 'p2', hero: 'A' }, { id: 'p3', hero: 'B' }]);
  assert.deepEqual([...picked].map(([id, look]) => [id, look.id]), [['p1', 'C'], ['p2', 'A'], ['p3', 'B']]);
  const seats = assignHeroes([{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]);
  assert.deepEqual([...seats.values()].map(look => look.id), ['A', 'B', 'C']);
  assert.equal(assignHeroes([{ id: 'p1', hero: 'no-such-hero' }]).get('p1').id, 'A', 'an unknown hero falls back to the seat');
  assert.equal(assignHeroes().size, 0);
});
