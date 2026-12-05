import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { HeroSelectGate } from '../server/rooms/StartGate.js';
import { EVENTS } from '../web/js/game/events.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { ChapterProgression } from '../web/js/level/ChapterProgression.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { StartCountdownWidget } from '../web/js/ui/hud/StartCountdownWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { FakeMember } from './support/FakeMember.js';

const STEP_MS = STEP_SECONDS * 1000;

/** A RoomServer running SessionRoomGame on a fake clock (as in SessionRoomGame.test.js). */
function makeServer(t, gameOptions = {}, createGate) {
  const clock = { ms: 1_000_000 };
  const now = () => clock.ms;
  const games = [];
  const server = new RoomServer({
    now, levels: new LevelCatalog(['ch2', 'ch3', 'empty']), ...(createGate ? { createGate } : {}),
    createGame: () => {
      const game = new SessionRoomGame({ now, sessionOptions: { rng: () => 0.5 }, ...gameOptions });
      games.push(game);
      return game;
    },
  });
  t.after(() => { for (const game of games) game.end(); });
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  const connect = label => {
    const connection = new FakeMember(label);
    server.connect(connection);
    return connection;
  };
  const run = (steps, each = () => {}) => {
    for (let index = 0; index < steps; index++) {
      clock.ms += STEP_MS;
      each(index);
      server.tick(STEP_SECONDS);
    }
  };
  return { server, games, send, connect, run };
}

/** Host and guest in a room on ch2, the host pressed start. */
function startRoom(t, gameOptions, createGate) {
  const harness = makeServer(t, gameOptions, createGate);
  const { send, connect } = harness;
  const host = connect('host');
  send(host, { t: 'create', name: 'Ann', level: 'ch2' });
  const guest = connect('guest');
  send(guest, { t: 'join', name: 'Bo', code: host.last.code });
  send(host, { t: 'start' });
  return { ...harness, host, guest, room: harness.server.findRoom(host.last.code) };
}

function assertEveryMessageParses(...connections) {
  for (const connection of connections) {
    for (const message of connection.sent) {
      assert.deepEqual(parseServerMessage(JSON.stringify(message)), message, `${connection.label}: ${message.t}`);
    }
  }
}

const spawned = connection => connection.ofType('event').filter(message => message.name === EVENTS.ENEMY_SPAWNED);

test('after hero select the first five seconds bring no zombies and the snapshots count them down', t => {
  const { host, guest, room, run, send } = startRoom(t, { startGraceSeconds: 5 }, () => new HeroSelectGate());
  assert.equal(room.state, 'picking');
  send(host, { t: 'pick', hero: 'A' });
  send(guest, { t: 'pick', hero: 'B' });
  assert.equal(room.state, 'playing');
  run(149);
  for (const connection of [host, guest]) {
    const snapshots = connection.ofType('snapshot');
    assert.ok(snapshots.length > 0);
    for (const snapshot of snapshots) {
      assert.equal(snapshot.state, 'playing');
      assert.equal(snapshot.enemies.length, 0);
      for (const player of snapshot.players) assert.equal(player.health, player.maxHealth);
    }
    assert.equal(spawned(connection).length, 0);
    const graces = snapshots.map(snapshot => snapshot.grace);
    assert.equal(graces[0], 5);
    assert.equal(graces.at(-1), 1);
    for (let index = 0; index < graces.length; index++) {
      assert.ok(graces[index] >= 1 && graces[index] <= 5);
      if (index > 0) assert.ok(graces[index] <= graces[index - 1], 'the count never goes up');
    }
  }
  const before = host.sent.length;
  run(30 * 20);
  assert.ok(spawned(host).length >= 1, 'zombies come once the grace is over');
  assert.equal('grace' in host.ofType('snapshot').at(-1), false);
  const firstSpawn = host.sent.findIndex(message => message.t === 'event' && message.name === EVENTS.ENEMY_SPAWNED);
  assert.ok(firstSpawn >= before, 'the first zombie comes after the grace');
  assertEveryMessageParses(host, guest);
});

test('the browser reads the last grace snapshot into the countdown', t => {
  const { host, room, run } = startRoom(t, { startGraceSeconds: 5 });
  run(149);
  const snapshot = host.ofType('snapshot').at(-1);
  const view = new NetworkedSession({ you: 'p1', room: host.ofType('room').at(-1) });
  view.applySnapshot(snapshot);
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
  assert.equal(status.graceSeconds, snapshot.grace);
  assert.deepEqual(StartCountdownWidget.describe(status, new I18n()),
    { label: '殭屍出現倒數', count: '1', aria: '殭屍 1 秒後出現' });
  assert.equal(room.state, 'playing');
});

test('control: without a grace zombies come at once and no snapshot has a grace', t => {
  const { host, run } = startRoom(t, { startGraceSeconds: 0 });
  run(3);
  assert.ok(spawned(host).length >= 1);
  assert.ok(host.ofType('snapshot').every(snapshot => !('grace' in snapshot)));
});

test('a team that regroups gets a new grace', t => {
  const { host, guest, room, run, send, games } = startRoom(t,
    { startGraceSeconds: 5, progression: new ChapterProgression(new ChapterCatalog()) });
  run(200);
  games[0].session.win();
  run(3);
  send(guest, { t: 'regroup' });
  send(host, { t: 'ready', ready: true });
  send(guest, { t: 'ready', ready: true });
  assert.equal(room.state, 'playing');
  host.clear();
  guest.clear();
  run(10);
  const snapshots = host.ofType('snapshot');
  assert.ok(snapshots.length > 0);
  assert.ok(snapshots.every(snapshot => snapshot.grace === 5 && snapshot.enemies.length === 0));
});

test('the next chapter starts with a new grace', t => {
  const { host, guest, room, run, games } = startRoom(t, { startGraceSeconds: 5 });
  run(200);
  games[0].session.win();
  run(1);
  assert.equal(room.level, 'ch3');
  host.clear();
  guest.clear();
  run(30);
  const snapshots = host.ofType('snapshot');
  assert.ok(snapshots.length > 0);
  assert.ok(snapshots.every(snapshot => snapshot.level === 'ch3' && snapshot.grace >= 4));
  assert.equal(spawned(host).length, 0);
});
