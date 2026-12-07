import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { FakeMember } from './support/FakeMember.js';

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
  const code = host.last.code;
  return { server, connect, send, host, code };
}

function assertEveryMessageParses(...connections) {
  for (const connection of connections) {
    for (const message of connection.sent) {
      assert.deepEqual(parseServerMessage(JSON.stringify(message)), message, `${connection.label}: ${message.t}`);
    }
  }
}

test('add-bot and remove-bot messages are validated', () => {
  const parser = new MessageParser();
  assert.deepEqual(parser.parse('{"t":"add-bot"}'), { t: 'add-bot' });
  assert.deepEqual(parser.parse('{"t":"remove-bot","id":"p2"}'), { t: 'remove-bot', id: 'p2' });
  for (const bad of ['{"t":"remove-bot","id":"p4"}', '{"t":"remove-bot","id":"x"}', '{"t":"remove-bot"}']) {
    assert.equal(parser.parse(bad), null, bad);
  }
});

test('outside a room add-bot and remove-bot say no-room', () => {
  const { server, connect, send } = harness();
  const stray = connect('stray');
  send(stray, { t: 'add-bot' });
  send(stray, { t: 'remove-bot', id: 'p2' });
  assert.deepEqual(stray.ofType('error').map(message => message.code), ['no-room', 'no-room']);
  assert.ok(server);
});

test('only the host may add or remove AI teammates', () => {
  const { send, connect, host, code } = harness();
  const guest = connect('guest');
  send(guest, { t: 'join', name: 'Bo', code });
  send(guest, { t: 'add-bot' });
  assert.equal(guest.last.code, 'not-host');
  send(host, { t: 'add-bot' });
  guest.clear();
  send(guest, { t: 'remove-bot', id: 'p3' });
  assert.equal(guest.last.code, 'not-host');
});

test('the host adds an AI and both people hear a roster with bot: true', () => {
  const { send, connect, host, code } = harness();
  const guest = connect('guest');
  send(guest, { t: 'join', name: 'Bo', code });
  host.clear();
  guest.clear();
  send(host, { t: 'add-bot' });
  for (const connection of [host, guest]) {
    const room = connection.ofType('room').at(-1);
    assert.deepEqual(room.players.map(player => [player.id, player.name, player.bot === true]),
      [['p1', 'Ann', false], ['p2', 'Bo', false], ['p3', 'AI 1', true]]);
  }
  send(host, { t: 'remove-bot', id: 'p3' });
  assert.equal(host.ofType('room').at(-1).players.length, 2);
  assertEveryMessageParses(host, guest);
});

test('a full room, a started room and a person’s seat are refused with their own codes', () => {
  const { send, connect, host, code } = harness();
  send(connect('b'), { t: 'join', name: 'Bo', code });
  send(connect('c'), { t: 'join', name: 'Cy', code });
  send(host, { t: 'add-bot' });
  assert.equal(host.last.code, 'full');
  send(host, { t: 'remove-bot', id: 'p2' });
  assert.equal(host.last.code, 'not-bot');
});

test('after start neither message works', () => {
  const { send, host } = harness();
  send(host, { t: 'add-bot' });
  send(host, { t: 'start' });
  host.clear();
  send(host, { t: 'add-bot' });
  assert.equal(host.last.code, 'started');
  send(host, { t: 'remove-bot', id: 'p2' });
  assert.equal(host.last.code, 'started');
});
