import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { Room, BotResult } from '../server/rooms/Room.js';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { FakeMember } from './support/FakeMember.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));

function harness() {
  const server = new RoomServer({ levels: new LevelCatalog(['ch2']) });
  const connect = label => {
    const connection = new FakeMember(label);
    server.connect(connection);
    return connection;
  };
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  const host = connect('host');
  send(host, { t: 'create', name: 'Ann', level: 'ch2' });
  return { server, connect, send, host, code: host.last.code };
}

test('bot-skill takes one of the three SkillProfile names and nothing else (G80)', () => {
  const parser = new MessageParser();
  for (const skill of ['novice', 'normal', 'expert']) {
    assert.deepEqual(parser.parse(JSON.stringify({ t: 'bot-skill', skill })), { t: 'bot-skill', skill });
  }
  for (const bad of ['{"t":"bot-skill"}', '{"t":"bot-skill","skill":"godlike"}', '{"t":"bot-skill","skill":2}',
    '{"t":"bot-skill","skill":"Expert"}']) {
    assert.equal(parser.parse(bad), null, bad);
  }
});

test('a new room announces botSkill normal, and the message still parses in the browser', () => {
  const { host } = harness();
  const room = host.ofType('room').at(-1);
  assert.equal(room.botSkill, 'normal');
  assert.deepEqual(parseServerMessage(JSON.stringify(room)), room);
});

test('outside a room bot-skill says no-room', () => {
  const { connect, send } = harness();
  const stray = connect('stray');
  send(stray, { t: 'bot-skill', skill: 'expert' });
  assert.equal(stray.last.code, 'no-room');
});

test('only the host may choose the AI skill; everyone hears the choice', () => {
  const { send, connect, host, code } = harness();
  const guest = connect('guest');
  send(guest, { t: 'join', name: 'Bo', code });
  send(host, { t: 'add-bot' });
  guest.clear();
  host.clear();
  send(guest, { t: 'bot-skill', skill: 'expert' });
  assert.equal(guest.last.code, 'not-host');
  assert.equal(host.sent.length, 0, 'a refused choice tells nobody else');

  send(host, { t: 'bot-skill', skill: 'expert' });
  for (const connection of [host, guest]) {
    const room = connection.ofType('room').at(-1);
    assert.equal(room.botSkill, 'expert', connection.label);
    assert.deepEqual(parseServerMessage(JSON.stringify(room)), room);
  }
});

test('a player who joins later is told the chosen skill', () => {
  const { send, connect, host, code } = harness();
  send(host, { t: 'bot-skill', skill: 'novice' });
  const late = connect('late');
  send(late, { t: 'join', name: 'Cy', code });
  assert.equal(late.ofType('room').at(-1).botSkill, 'novice');
});

test('once start was pressed the skill is settled: started', () => {
  const { send, host } = harness();
  send(host, { t: 'add-bot' });
  send(host, { t: 'start' });
  host.clear();
  send(host, { t: 'bot-skill', skill: 'expert' });
  assert.equal(host.last.code, 'started');
});

test('Room.setBotSkill: the lobby only, a known name only, normal by default', () => {
  const room = new Room('AB2C', 'ch2');
  room.add(new FakeMember('a'), 'Ann');
  assert.equal(room.botSkill, 'normal');
  assert.equal(room.describeFor('p1').botSkill, 'normal');
  assert.equal(room.setBotSkill('expert'), BotResult.OK);
  assert.equal(room.describeFor('p1').botSkill, 'expert');
  assert.throws(() => room.setBotSkill('godlike'), RangeError);
  room.state = 'playing';
  assert.equal(room.setBotSkill('novice'), BotResult.STARTED);
  assert.equal(room.botSkill, 'expert');
});

/** A room stand-in with one person and one AI seat that records nothing. */
function fakeRoom(botSkill) {
  const room = {
    level: 'ch2', players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }],
    broadcast() {}, announce() {}, sendTo() {},
  };
  if (botSkill !== undefined) room.botSkill = botSkill;
  return room;
}

function newGame(t, bots = {}) {
  const game = new SessionRoomGame({
    now: () => 1_000_000, loadLevel: () => ch2, sessionOptions: { rng: () => 0.5 }, startGraceSeconds: 600,
    bots: { randomFor: () => () => 0.5, ...bots },
  });
  t.after(() => game.end());
  return game;
}

const skillOf = (game, id = 'p2') => game.squad.brains.get(id).skill.name;

test('the AI seats are built with the room’s botSkill, normal when the host never chose', t => {
  const game = newGame(t);
  game.start(fakeRoom('normal'));
  assert.equal(skillOf(game), 'normal');
  game.end();
  game.start(fakeRoom('expert'));
  assert.equal(skillOf(game), 'expert');
});

test('the room’s choice wins over the game’s bots.skill, which stays for a room that says none (the simulator)', t => {
  const game = newGame(t, { skill: 'novice' });
  game.start(fakeRoom());
  assert.equal(skillOf(game), 'novice');
  game.end();
  game.start(fakeRoom('expert'));
  assert.equal(skillOf(game), 'expert');
  assert.equal(game.botOptions.skill, 'novice', 'the game’s own options are not changed');
});

test('changeLevel builds the next floor’s AI with the same chosen skill', t => {
  const game = newGame(t);
  const room = fakeRoom('novice');
  game.start(room);
  assert.equal(game.changeLevel(room, { target: 'ch2', from: null }), true);
  assert.equal(skillOf(game), 'novice');
});
