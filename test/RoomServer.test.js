import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomServer } from '../server/RoomServer.js';
import { RoomCodes } from '../server/rooms/RoomCodes.js';
import { RoomGame } from '../server/rooms/RoomGame.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { FakeMember } from './support/FakeMember.js';

/** A server with predictable codes: AAAA, BBBB, CCCC, ... */
function makeServer(options = {}) {
  let next = 0;
  const alphabetSize = 31;
  const codes = new RoomCodes({ random: () => (Math.floor(next++ / 4) % alphabetSize + 0.5) / alphabetSize });
  return new RoomServer({ codes, now: () => 5000, levels: new LevelCatalog(['ch2', 'ch3']), ...options });
}

function connect(server, label) {
  const connection = new FakeMember(label);
  server.connect(connection);
  return connection;
}

const send = (server, connection, message) =>
  server.receive(connection, typeof message === 'string' ? message : JSON.stringify(message));

function createRoom(server, name = 'Ann') {
  const host = connect(server, name);
  send(server, host, { t: 'create', name, level: 'ch2' });
  return { host, code: host.last.code };
}

test('create opens a room with a fresh code and replies with room', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  assert.equal(code, 'AAAA');
  const { token, ...room } = host.last;
  assert.deepEqual(room, {
    t: 'room', code: 'AAAA', you: 'p1', host: 'p1', players: [{ id: 'p1', name: 'Ann' }], level: 'ch2', startLevel: 'ch2', state: 'lobby',
    botSkill: 'normal',
  });
  assert.match(token, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(createRoom(server, 'Bo').code, 'BBBB');
  assert.equal(server.rooms.size, 2);
});

test('a new room never reuses the code of a live room', () => {
  const draws = [0, 0, 0, 0, 0, 0, 0, 0, 0.04, 0.04, 0.04, 0.04];
  const server = makeServer({ codes: new RoomCodes({ random: () => draws.shift() ?? 0 }) });
  assert.equal(createRoom(server).code, 'AAAA');
  assert.equal(createRoom(server, 'Bo').code, 'BBBB');
});

test('create with a level outside the catalog gets bad-level and changes nothing', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  send(server, host, { t: 'create', name: 'Ann', level: 'ch9' });
  assert.deepEqual(host.last, { t: 'error', code: 'bad-level' });
  assert.deepEqual([...server.rooms.keys()], [code]);
  assert.equal(server.clients.get(host).room.code, code);
});

test('join by code adds the player and updates everyone', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  send(server, guest, { t: 'join', name: 'Bo', code: code.toLowerCase() });
  const players = [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }];
  const { token, ...room } = guest.last;
  assert.deepEqual(room, { t: 'room', code, you: 'p2', host: 'p1', players, level: 'ch2', startLevel: 'ch2', state: 'lobby', botSkill: 'normal' });
  assert.notEqual(token, host.last.token, 'every seat has its own token');
  assert.deepEqual(host.last.players, players);
  assert.equal(host.last.you, 'p1');
});

test('a fourth player gets full', () => {
  const server = makeServer();
  const { code } = createRoom(server);
  for (const name of ['Bo', 'Cy']) send(server, connect(server, name), { t: 'join', name, code });
  const late = connect(server, 'Dee');
  send(server, late, { t: 'join', name: 'Dee', code });
  assert.deepEqual(late.sent, [{ t: 'error', code: 'full' }]);
  assert.equal(server.findRoom(code).size, 3);
});

test('joining after start gets started, and start twice gets started', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  send(server, guest, { t: 'join', name: 'Bo', code });
  send(server, host, { t: 'start' });
  assert.equal(host.last.state, 'playing');
  assert.equal(guest.last.state, 'playing');
  send(server, guest, { t: 'start' });
  assert.deepEqual(guest.last, { t: 'error', code: 'started' }, 'once playing, everyone hears started');
  const late = connect(server, 'Cy');
  send(server, late, { t: 'join', name: 'Cy', code });
  assert.deepEqual(late.sent, [{ t: 'error', code: 'started' }]);
  send(server, host, { t: 'start' });
  assert.deepEqual(host.last, { t: 'error', code: 'started' });
});

test('only the host may start: others get not-host, and the host passes on when the host leaves', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  const third = connect(server, 'Cy');
  send(server, guest, { t: 'join', name: 'Bo', code });
  send(server, third, { t: 'join', name: 'Cy', code });
  assert.equal(third.last.host, 'p1');
  const before = host.sent.length;
  send(server, guest, { t: 'start' });
  assert.deepEqual(guest.last, { t: 'error', code: 'not-host' });
  assert.equal(server.findRoom(code).state, 'lobby');
  assert.equal(host.sent.length, before, 'a refused start tells nobody else');
  send(server, host, { t: 'leave' });
  assert.deepEqual([guest.last.host, third.last.host], ['p2', 'p2'], 'the earliest remaining member is the new host');
  send(server, third, { t: 'start' });
  assert.deepEqual(third.last, { t: 'error', code: 'not-host' });
  send(server, guest, { t: 'start' });
  assert.equal(third.last.state, 'playing');
});

test('unknown codes and start outside a room get no-room', () => {
  const server = makeServer();
  const lost = connect(server, 'Ann');
  send(server, lost, { t: 'join', name: 'Ann', code: 'ZZZZ' });
  send(server, lost, { t: 'start' });
  assert.deepEqual(lost.sent, [{ t: 'error', code: 'no-room' }, { t: 'error', code: 'no-room' }]);
});

test('a malformed join code is bad-message, a well-formed absent one is no-room', () => {
  const server = makeServer();
  const lost = connect(server, 'Ann');
  send(server, lost, { t: 'join', name: 'Ann', code: 'O0IL' });
  send(server, lost, { t: 'join', name: 'Ann', code: 'toolong' });
  send(server, lost, { t: 'join', name: 'Ann', code: 'zzzz' });
  assert.deepEqual(lost.sent.map(message => message.code), ['bad-message', 'bad-message', 'no-room']);
});

test('leaving updates the others and the last one out deletes the room', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  send(server, guest, { t: 'join', name: 'Bo', code });
  send(server, host, { t: 'leave' });
  assert.deepEqual(guest.last.players, [{ id: 'p2', name: 'Bo' }], 'the creator leaving does not close the room');
  assert.ok(server.findRoom(code));
  const hostMessages = host.sent.length;
  send(server, host, { t: 'leave' });
  assert.equal(host.sent.length, hostMessages, 'leave outside a room is a no-op');
  server.disconnect(guest);
  assert.equal(server.findRoom(code), null);
  assert.equal(server.rooms.size, 0);
  assert.equal(server.clients.size, 1);
});

test('a reused slot is not touched when its previous owner disconnects later', () => {
  const server = makeServer();
  const { host, code } = createRoom(server);
  const leaver = connect(server, 'Bo');
  send(server, leaver, { t: 'join', name: 'Bo', code });
  send(server, leaver, { t: 'leave' });
  const newcomer = connect(server, 'Cy');
  send(server, newcomer, { t: 'join', name: 'Cy', code });
  assert.equal(newcomer.last.you, 'p2', 'the freed slot is reused');
  const before = { host: host.sent.length, newcomer: newcomer.sent.length };
  server.disconnect(leaver);
  const room = server.findRoom(code);
  assert.deepEqual(room.players, [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Cy' }]);
  assert.equal(server.clients.get(newcomer).playerId, 'p2');
  assert.equal(server.clients.get(newcomer).room, room);
  assert.equal(host.sent.length, before.host, 'no roster change was announced');
  assert.equal(newcomer.sent.length, before.newcomer);
});

test('a game sends each player their own message, and survivors keep getting ticks', () => {
  class SnapshotGame extends RoomGame {
    constructor() { super(); this.tickCount = 0; }
    tick(room) {
      this.tickCount++;
      for (const { id } of room.players) room.sendTo(id, { t: 'snapshot', tick: this.tickCount, ack: `ack-${id}` });
    }
  }
  const server = makeServer({ createGame: () => new SnapshotGame() });
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  send(server, guest, { t: 'join', name: 'Bo', code });
  send(server, host, { t: 'start' });
  server.tick(1 / 30);
  assert.deepEqual(host.ofType('snapshot'), [{ t: 'snapshot', tick: 1, ack: 'ack-p1' }]);
  assert.deepEqual(guest.ofType('snapshot'), [{ t: 'snapshot', tick: 1, ack: 'ack-p2' }]);
  send(server, host, { t: 'leave' });
  server.tick(1 / 30);
  server.tick(1 / 30);
  assert.deepEqual(guest.ofType('snapshot').map(message => message.tick), [1, 2, 3]);
  assert.equal(host.ofType('snapshot').length, 1);
  assert.deepEqual(guest.ofType('room').at(-1).players, [{ id: 'p2', name: 'Bo' }]);
});

test('a connection is in at most one room', () => {
  const server = makeServer();
  const first = createRoom(server, 'Ann');
  const second = createRoom(server, 'Bo');
  const roamer = connect(server, 'Cy');
  send(server, roamer, { t: 'join', name: 'Cy', code: first.code });
  send(server, roamer, { t: 'join', name: 'Cy', code: first.code });
  assert.equal(server.findRoom(first.code).size, 2, 'joining the same room twice does not duplicate');
  send(server, roamer, { t: 'join', name: 'Cy', code: second.code });
  assert.equal(server.findRoom(first.code).size, 1);
  assert.equal(server.findRoom(second.code).size, 2);
  send(server, second.host, { t: 'create', name: 'Bo', level: 'ch3' });
  assert.equal(server.findRoom(second.code).size, 1);
  assert.equal(second.host.last.level, 'ch3');
  assert.equal(server.rooms.size, 3);
});

test('a refused join keeps the player in their current room', () => {
  const server = makeServer();
  const playing = createRoom(server, 'Bo');
  send(server, playing.host, { t: 'start' });
  const stay = createRoom(server, 'Cy');
  send(server, stay.host, { t: 'join', name: 'Cy', code: playing.code });
  assert.deepEqual(stay.host.last, { t: 'error', code: 'started' });
  assert.equal(server.findRoom(stay.code).size, 1);
  assert.equal(server.findRoom(playing.code).size, 1);
});

class SilentLogger {
  constructor() { this.errors = []; }
  error(...args) { this.errors.push(args); }
}

test('create keeps the player in their old room when no code is free', () => {
  const calls = [];
  class SpyGame extends RoomGame {
    memberLeft(room, id) { calls.push(['left', id]); }
    end(room) { calls.push(['end', room.code]); }
  }
  const logger = new SilentLogger();
  const server = makeServer({
    codes: new RoomCodes({ random: () => 0, maxAttempts: 3 }),
    createGame: () => new SpyGame(),
    logger,
  });
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  send(server, guest, { t: 'join', name: 'Bo', code });
  const roster = host.last.players;
  send(server, guest, { t: 'create', name: 'Bo', level: 'ch3' });
  assert.deepEqual(guest.last, { t: 'error', code: 'server-error' });
  assert.equal(logger.errors.length, 1);
  assert.deepEqual(calls, [], 'the old room never saw the player leave');
  assert.equal(server.rooms.size, 1);
  const room = server.findRoom(code);
  assert.deepEqual(room.players, roster);
  assert.equal(server.clients.get(guest).playerId, 'p2');
  assert.equal(server.clients.get(guest).room, room);
  send(server, guest, { t: 'ping', c: 1 });
  assert.deepEqual(guest.last, { t: 'pong', c: 1, s: 5000 });
});

test('create keeps the player in their old room when the game factory throws', () => {
  let made = 0;
  const logger = new SilentLogger();
  const server = makeServer({
    createGame: () => { if (made++ > 0) throw new Error('boom'); return new RoomGame(); },
    logger,
  });
  const { host, code } = createRoom(server);
  send(server, host, { t: 'create', name: 'Ann', level: 'ch3' });
  assert.deepEqual(host.last, { t: 'error', code: 'server-error' });
  assert.deepEqual([...server.rooms.keys()], [code]);
  assert.equal(server.findRoom(code).size, 1);
});

test('a failed start tells every member start-failed and the room can try again', () => {
  let attempts = 0;
  class FlakyGame extends RoomGame {
    start() { if (attempts++ === 0) throw new Error('not ready'); }
  }
  const server = makeServer({ createGame: () => new FlakyGame(), logger: new SilentLogger() });
  const { host, code } = createRoom(server);
  const guest = connect(server, 'Bo');
  send(server, guest, { t: 'join', name: 'Bo', code });
  host.clear();
  guest.clear();
  send(server, host, { t: 'start' });
  assert.deepEqual(host.sent, [{ t: 'error', code: 'start-failed' }]);
  assert.deepEqual(guest.sent, [{ t: 'error', code: 'start-failed' }]);
  assert.equal(server.findRoom(code).state, 'lobby');
  send(server, host, { t: 'start' });
  assert.equal(host.last.state, 'playing');
  assert.equal(guest.last.state, 'playing');
});

test('a throwing game tick is logged and does not stop other rooms', () => {
  const ticks = [];
  class TickGame extends RoomGame {
    constructor(code) { super(); this.code = code; }
    tick(room) { if (room.code === 'AAAA') throw new Error('bad tick'); ticks.push(room.code); }
  }
  const logger = new SilentLogger();
  const server = makeServer({ createGame: ({ code }) => new TickGame(code), logger });
  for (const name of ['Ann', 'Bo']) send(server, createRoom(server, name).host, { t: 'start' });
  server.tick(1 / 30);
  assert.deepEqual(ticks, ['BBBB']);
  assert.equal(logger.errors.length, 1);
});

test('malformed messages get bad-message and change nothing', () => {
  const server = makeServer();
  const client = connect(server, 'Ann');
  for (const text of ['garbage', '{"t":"create"}', '{"t":"fly"}', JSON.stringify({ t: 'ping', c: 1, x: 'y'.repeat(5000) })]) {
    send(server, client, text);
  }
  server.receive(client, Buffer.from('{"t":"leave"}'));
  assert.equal(client.sent.length, 5);
  assert.ok(client.sent.every(message => message.t === 'error' && message.code === 'bad-message'));
  assert.equal(server.rooms.size, 0);
  server.receive(new FakeMember(), '{"t":"leave"}');
});

test('actions missing their kind-specific field get bad-message and never reach the game', () => {
  const calls = [];
  class SpyGame extends RoomGame {
    action(room, id, message) { calls.push(message); }
  }
  const server = makeServer({ createGame: () => new SpyGame() });
  const { host } = createRoom(server);
  send(server, host, { t: 'start' });
  host.clear();
  for (const kind of ['switch', 'cycle', 'revive']) send(server, host, { t: 'action', seq: 1, kind, at: 0 });
  assert.deepEqual(host.sent, Array(3).fill({ t: 'error', code: 'bad-message' }));
  assert.deepEqual(calls, []);
  send(server, host, { t: 'action', seq: 2, kind: 'switch', at: 0, index: 1 });
  assert.deepEqual(calls, [{ t: 'action', seq: 2, kind: 'switch', at: 0, index: 1 }]);
});

test('ping is answered with pong carrying both clocks', () => {
  const server = makeServer();
  const client = connect(server, 'Ann');
  send(server, client, { t: 'ping', c: 1234.5 });
  assert.deepEqual(client.sent, [{ t: 'pong', c: 1234.5, s: 5000 }]);
});

test('input and action reach the room game only while playing', () => {
  const calls = [];
  class SpyGame extends RoomGame {
    start(room) { calls.push(['start', room.code]); }
    tick(room, dt) { calls.push(['tick', dt]); }
    input(room, id, message) { calls.push(['input', id, message.seq]); room.sendTo(id, { t: 'ack', seq: message.seq }); }
    action(room, id, message) { calls.push(['action', id, message.kind]); }
    memberLeft(room, id) { calls.push(['left', id]); }
    end(room) { calls.push(['end', room.code]); }
  }
  const server = makeServer({ createGame: () => new SpyGame() });
  const { host, code } = createRoom(server);
  const input = { t: 'input', seq: 1, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  send(server, host, input);
  server.tick(1 / 30);
  assert.deepEqual(calls, []);
  send(server, host, { t: 'start' });
  send(server, host, { ...input, seq: 2 });
  send(server, host, { t: 'action', seq: 3, kind: 'fire', at: 4000 });
  server.tick(0.25);
  send(server, host, { t: 'leave' });
  assert.deepEqual(calls, [
    ['start', code], ['input', 'p1', 2], ['action', 'p1', 'fire'], ['tick', 0.25], ['left', 'p1'], ['end', code],
  ]);
  assert.deepEqual(host.ofType('ack'), [{ t: 'ack', seq: 2 }]);
  const stray = connect(server, 'Bo');
  send(server, stray, input);
  assert.deepEqual(stray.sent, [], 'input outside a room is silently ignored');
});

test('create past maxRooms gets server-busy and opens nothing', () => {
  const server = makeServer({ maxRooms: 2 });
  createRoom(server, 'Ann');
  createRoom(server, 'Bo');
  const late = connect(server, 'Cy');
  send(server, late, { t: 'create', name: 'Cy', level: 'ch2' });
  assert.equal(late.last.t, 'error');
  assert.equal(late.last.code, 'server-busy');
  assert.equal(server.rooms.size, 2);
});

test('a room that empties frees its place under maxRooms', () => {
  const server = makeServer({ maxRooms: 1 });
  const first = createRoom(server, 'Ann');
  server.disconnect(first.host);
  assert.equal(server.rooms.size, 0);
  assert.equal(createRoom(server, 'Bo').host.last.t, 'room');
});

test('maxRooms must be a whole number of 1 or more', () => {
  assert.throws(() => makeServer({ maxRooms: 0 }), RangeError);
  assert.throws(() => makeServer({ maxRooms: 1.5 }), RangeError);
});
