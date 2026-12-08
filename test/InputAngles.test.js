import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { AngleField, INVALID } from '../server/protocol/Fields.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { FakeMember } from './support/FakeMember.js';

test('AngleField takes any finite angle and brings it into [-PI, PI)', () => {
  const field = new AngleField();
  assert.equal(field.read(1), 1);
  assert.equal(field.read(-Math.PI), -Math.PI);
  assert.ok(Math.abs(field.read(2 * Math.PI + 0.5) - 0.5) < 1e-9);
  assert.ok(Math.abs(field.read(-2 * Math.PI - 0.5) + 0.5) < 1e-9);
  const huge = field.read(1e306);
  assert.ok(huge >= -Math.PI && huge < Math.PI);
  assert.equal(field.read(Infinity), INVALID);
  assert.equal(field.read('1'), INVALID);
});

test('the input schema keeps yaw within one turn', () => {
  const message = new MessageParser().parse(JSON.stringify({ t: 'input', seq: 1, x: 0, y: 0, z: 0, yaw: 7, pitch: 0 }));
  assert.ok(Math.abs(message.yaw - (7 - 2 * Math.PI)) < 1e-9);
});

test('a client sending an enormous yaw cannot make the team\'s snapshots unreadable', t => {
  let ms = 1_000_000;
  let game;
  const server = new RoomServer({ now: () => ms, levels: new LevelCatalog(['ch2']),
    createGame: () => (game = new SessionRoomGame({ now: () => ms, sessionOptions: { rng: () => 0.5 } })) });
  t.after(() => game?.end());
  const host = new FakeMember('host'), cheat = new FakeMember('cheat');
  server.connect(host); server.connect(cheat);
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  send(host, { t: 'create', name: 'Ann', level: 'ch2' });
  send(cheat, { t: 'join', name: 'Bo', code: host.last.code });
  send(host, { t: 'start' });
  ms += 100; server.tick(0.1);
  const spawn = host.ofType('snapshot').at(-1).players.find(player => player.id === 'p2');
  send(cheat, { t: 'input', seq: 1, x: spawn.x, y: 0, z: spawn.z, yaw: 1e306, pitch: 0 });
  for (let i = 0; i < 6; i++) { ms += STEP_SECONDS * 1000; server.tick(STEP_SECONDS); }
  const last = host.ofType('snapshot').at(-1);
  assert.ok(parseServerMessage(JSON.stringify(last)), 'the host can still read the snapshot');
});
