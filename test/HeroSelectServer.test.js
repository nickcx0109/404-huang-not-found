import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomGame } from '../server/rooms/RoomGame.js';
import { HeroSelectGate } from '../server/rooms/StartGate.js';
import { RoomServer } from '../server/RoomServer.js';
import { RoomCodes } from '../server/rooms/RoomCodes.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { FakeMember } from './support/FakeMember.js';

class CountingGame extends RoomGame {
  constructor({ fail = false } = {}) { super(); this.starts = 0; this.fail = fail; this.left = []; }
  start(room) {
    this.starts++;
    this.rosterAtStart = room.players.map(player => player.hero ?? null);
    return !this.fail;
  }
  memberLeft(room, id) { this.left.push(id); }
}

function heroServer() {
  let next = 0;
  const codes = new RoomCodes({ random: () => (Math.floor(next++ / 4) % 31 + 0.5) / 31 });
  const games = [];
  const clock = { now: 5000 };
  const server = new RoomServer({
    codes, now: () => clock.now, levels: new LevelCatalog(['ch2']),
    createGame: () => { const game = new CountingGame(); games.push(game); return game; },
    createGate: () => new HeroSelectGate(),
  });
  const connect = name => {
    const connection = new FakeMember(name);
    server.connect(connection);
    return connection;
  };
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  return { server, games, connect, send, clock };
}

test('the pick message is validated: a hero must be A, B or C', () => {
  const parser = new MessageParser();
  assert.deepEqual(parser.parse('{"t":"pick","hero":"B"}'), { t: 'pick', hero: 'B' });
  assert.equal(parser.parse('{"t":"pick","hero":"D"}'), null);
  assert.equal(parser.parse('{"t":"pick"}'), null);
  assert.equal(parser.parse('{"t":"pick","hero":1}'), null);
  assert.deepEqual(parser.parse('{"t":"hover","hero":"C"}'), { t: 'hover', hero: 'C' });
  assert.equal(parser.parse('{"t":"hover","hero":"D"}'), null);
  assert.deepEqual(parser.parse('{"t":"unpick"}'), { t: 'unpick' });
});

test('over the wire: host starts, both click the same hero, one hears hero-taken, the game begins when all have picked', () => {
  const { games, connect, send } = heroServer();
  const ann = connect('Ann');
  const bo = connect('Bo');
  send(ann, { t: 'create', name: 'Ann', level: 'ch2' });
  send(bo, { t: 'join', name: 'Bo', code: ann.last.code });

  send(bo, { t: 'pick', hero: 'A' });
  assert.equal(bo.last.code, 'not-picking', 'the lobby takes no picks');
  send(bo, { t: 'start' });
  assert.equal(bo.last.code, 'not-host');
  send(ann, { t: 'start' });
  assert.equal(ann.last.state, 'picking');
  assert.equal(bo.last.state, 'picking');
  const late = connect('Cy');
  send(late, { t: 'join', name: 'Cy', code: ann.last.code });
  assert.equal(late.last.code, 'started', 'nobody joins a team that is choosing heroes');

  send(ann, { t: 'pick', hero: 'C' });
  send(bo, { t: 'pick', hero: 'C' });
  assert.deepEqual(bo.last, { t: 'error', code: 'hero-taken' }, 'only the one who was late is told');
  assert.equal(ann.ofType('error').length, 0);
  assert.deepEqual(ann.last.players.map(player => player.hero ?? null), ['C', null]);
  assert.equal(games[0].starts, 0);
  send(bo, { t: 'start' });
  assert.equal(bo.last.code, 'not-host', 'only the host may hurry the team');

  send(bo, { t: 'pick', hero: 'B' });
  assert.equal(games[0].starts, 1);
  assert.equal(ann.last.state, 'playing');
  assert.deepEqual(bo.last.players.map(({ id, hero }) => [id, hero]), [['p1', 'C'], ['p2', 'B']]);
  send(bo, { t: 'pick', hero: 'A' });
  assert.equal(bo.last.code, 'not-picking');
  const stranger = connect('Zed');
  send(stranger, { t: 'pick', hero: 'A' });
  assert.equal(stranger.last.code, 'no-room');
});

test('over the wire: the host presses start twice to begin without waiting', () => {
  const { games, connect, send, clock } = heroServer();
  const ann = connect('Ann');
  const bo = connect('Bo');
  send(ann, { t: 'create', name: 'Ann', level: 'ch2' });
  send(bo, { t: 'join', name: 'Bo', code: ann.last.code });
  send(ann, { t: 'start' });
  send(ann, { t: 'start' });
  assert.equal(games[0].starts, 0, 'a double click is one press');
  assert.equal(ann.ofType('error').length, 0);
  send(bo, { t: 'pick', hero: 'A' });
  clock.now += 2000;
  send(ann, { t: 'start' });
  assert.equal(games[0].starts, 1);
  assert.deepEqual(ann.last.players.map(player => player.hero), ['B', 'A']);
  send(ann, { t: 'start' });
  assert.equal(ann.last.code, 'started');
});

test('over the wire: a team that takes too long is started by the server tick', () => {
  const { server, games, connect, send, clock } = heroServer();
  const ann = connect('Ann');
  const bo = connect('Bo');
  send(ann, { t: 'create', name: 'Ann', level: 'ch2' });
  send(bo, { t: 'join', name: 'Bo', code: ann.last.code });
  send(ann, { t: 'start' });
  assert.equal(bo.last.pickSeconds, 60);
  send(bo, { t: 'pick', hero: 'C' });
  clock.now += 59_000;
  server.tick(1 / 30);
  assert.equal(games[0].starts, 0);
  clock.now += 1_000;
  server.tick(1 / 30);
  assert.equal(games[0].starts, 1);
  assert.deepEqual(bo.last.players.map(player => player.hero), ['A', 'C']);
  assert.equal(bo.last.state, 'playing');
});
