import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, RoomState, StartResult, RegroupResult, AdmitRefusal } from '../server/rooms/Room.js';
import { RoomGame } from '../server/rooms/RoomGame.js';
import { HeroSelectGate } from '../server/rooms/StartGate.js';
import { RoomServer } from '../server/RoomServer.js';
import { RoomCodes } from '../server/rooms/RoomCodes.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { FakeMember } from './support/FakeMember.js';

/** A game that is over when the test says so. */
class EndingGame extends RoomGame {
  constructor({ failRestart = false } = {}) {
    super();
    this.starts = 0;
    this.ends = 0;
    this.over = false;
    this.failRestart = failRestart;
  }
  get finished() { return this.over; }
  start() {
    this.starts++;
    this.over = false;
    return !(this.failRestart && this.starts > 1);
  }
  end() { this.ends++; }
}

/** A team of `names` that picked heroes A, B, C and is playing ch2. */
function playingTeam(names = ['Ann', 'Bo'], game = new EndingGame()) {
  const room = new Room('ABCD', 'ch2', game, { gate: new HeroSelectGate(), logger: { error() {} } });
  const members = names.map(name => {
    const member = new FakeMember(name);
    room.add(member, name);
    return member;
  });
  room.start(0);
  names.forEach((name, index) => room.pick(`p${index + 1}`, 'ABC'[index]));
  assert.equal(room.state, RoomState.PLAYING);
  return { room, game, members };
}

const readyOf = message => message.players.map(player => player.ready === true);

test('a team cannot regroup while the game is still being played', () => {
  const { room, game } = playingTeam();
  assert.equal(room.regroup('p1'), RegroupResult.NOT_OVER);
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal(game.ends, 0);
  assert.equal(room.ready('p1', true), RegroupResult.NOT_REGROUPING, 'nobody says ready during a game');
});

test('after a lost game the team regroups; one ready is not enough, all ready starts the level over', () => {
  const { room, game, members: [ann, bo] } = playingTeam();
  game.over = true;
  assert.equal(room.regroup('p1'), RegroupResult.OK);
  assert.equal(game.ends, 1, 'the lost game is over for good');
  assert.equal(room.state, RoomState.REGROUP);
  assert.equal(ann.last.state, 'regroup');
  assert.equal(bo.last.state, 'regroup', 'the teammate is told too');
  assert.deepEqual(readyOf(ann.last), [false, false]);
  assert.deepEqual(ann.last.players.map(player => player.hero), ['A', 'B'], 'heroes are kept');
  assert.equal(ann.last.code, 'ABCD');
  assert.equal(room.admitRefusal(), AdmitRefusal.STARTED, 'nobody new joins a team that regroups');

  bo.clear();
  assert.equal(room.regroup('p2'), RegroupResult.OK, 'the teammate pressing 重新開始 too is fine');
  assert.equal(bo.sent.length, 1);
  assert.equal(bo.last.state, 'regroup');
  assert.equal(game.ends, 1, 'the second press does not end anything again');

  assert.equal(room.ready('p1', true), RegroupResult.OK);
  assert.deepEqual(readyOf(bo.last), [true, false], 'everyone sees who is ready');
  assert.equal(game.starts, 1, 'one of two ready does not start');
  assert.equal(room.ready('p2', true), RegroupResult.OK);
  assert.equal(game.starts, 2, 'all ready: the level starts over');
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal(ann.last.state, 'playing');
  assert.deepEqual(readyOf(ann.last), [false, false], 'ready is only for the regroup');
  assert.deepEqual(ann.last.players.map(player => player.hero), ['A', 'B']);
});

test('ready can be taken back, and the host cannot start for the team', () => {
  const { room, game, members: [ann] } = playingTeam();
  game.over = true;
  room.regroup('p2');
  room.ready('p1', true);
  room.ready('p1', false);
  assert.deepEqual(readyOf(ann.last), [false, false]);
  assert.equal(room.start(0), StartResult.REGROUPING);
  room.ready('p2', true);
  assert.equal(game.starts, 1, 'the host took it back, so the team still waits');
  assert.equal(room.state, RoomState.REGROUP);
  room.ready('p1', true);
  assert.equal(game.starts, 2);
});

test('who leaves is no longer waited for; the others stay and may start', () => {
  const { room, game, members: [ann, bo, cy] } = playingTeam(['Ann', 'Bo', 'Cy']);
  game.over = true;
  room.regroup('p1');
  room.ready('p1', true);
  room.ready('p3', true);
  room.remove('p3');
  assert.equal(game.starts, 1, 'the one who left was ready, the one who stayed is not');
  assert.deepEqual(ann.last.players.map(player => [player.id, player.ready === true]), [['p1', true], ['p2', false]]);
  room.remove('p2');
  assert.equal(game.starts, 2, 'the last one waited for left: the rest are all ready');
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal(bo.closed || cy.closed, false);
});

test('a dropped connection takes back its ready and holds the team until it returns', () => {
  const { room, game, members: [ann] } = playingTeam();
  game.over = true;
  room.regroup('p1');
  room.ready('p2', true);
  const token = room.members.get('p2').token;
  assert.equal(room.drop('p2', 10_000), true, 'the seat is held');
  assert.deepEqual(readyOf(ann.last), [false, false]);
  room.ready('p1', true);
  assert.equal(game.starts, 1, 'the away teammate is still waited for');
  const back = new FakeMember('Bo again');
  room.reclaim(token, back);
  assert.equal(back.last.state, 'regroup');
  room.ready('p2', true);
  assert.equal(game.starts, 2);
});

test('a restart that fails keeps the team together and asks again', () => {
  const { room, game, members: [ann] } = playingTeam(['Ann', 'Bo'], new EndingGame({ failRestart: true }));
  game.over = true;
  room.regroup('p1');
  room.ready('p1', true);
  room.ready('p2', true);
  assert.equal(game.starts, 2);
  assert.equal(room.state, RoomState.REGROUP, 'not back to the lobby');
  assert.ok(ann.ofType('error').some(message => message.code === 'start-failed'));
  assert.deepEqual(readyOf(ann.last), [false, false]);
  assert.deepEqual(ann.last.players.map(player => player.hero), ['A', 'B'], 'the heroes survive a failed restart');
});

test('over the wire: regroup and ready are validated and answered', () => {
  const parser = new MessageParser();
  assert.deepEqual(parser.parse('{"t":"regroup"}'), { t: 'regroup' });
  assert.deepEqual(parser.parse('{"t":"ready","ready":true}'), { t: 'ready', ready: true });
  assert.equal(parser.parse('{"t":"ready"}'), null);
  assert.equal(parser.parse('{"t":"ready","ready":"yes"}'), null);

  let next = 0;
  const games = [];
  const server = new RoomServer({
    codes: new RoomCodes({ random: () => (Math.floor(next++ / 4) % 31 + 0.5) / 31 }),
    now: () => 5000, levels: new LevelCatalog(['ch2']),
    createGame: () => { const game = new EndingGame(); games.push(game); return game; },
  });
  const connect = name => { const connection = new FakeMember(name); server.connect(connection); return connection; };
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  const ann = connect('Ann');
  const bo = connect('Bo');
  send(ann, { t: 'regroup' });
  assert.equal(ann.last.code, 'no-room');
  send(ann, { t: 'create', name: 'Ann', level: 'ch2' });
  send(bo, { t: 'join', name: 'Bo', code: ann.last.code });
  send(bo, { t: 'ready', ready: true });
  assert.equal(bo.last.code, 'not-regrouping');
  send(ann, { t: 'start' });
  assert.equal(ann.last.state, 'playing');
  send(bo, { t: 'regroup' });
  assert.equal(bo.last.code, 'not-over');
  games[0].over = true;
  send(bo, { t: 'regroup' });
  assert.equal(ann.last.state, 'regroup');
  send(ann, { t: 'start' });
  assert.equal(ann.last.code, 'regrouping');
  send(ann, { t: 'ready', ready: true });
  send(bo, { t: 'ready', ready: true });
  assert.equal(games[0].starts, 2);
  assert.equal(bo.last.state, 'playing');
  send(bo, { t: 'leave' });
  assert.deepEqual(ann.last.players.map(player => player.id), ['p1'], 'who goes to the main menu leaves the team');
});
