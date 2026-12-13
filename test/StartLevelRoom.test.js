import test from 'node:test';
import assert from 'node:assert/strict';
import { StartLevels } from '../web/js/level/StartLevels.js';
import { CHAPTERS } from '../web/js/level/chapters.js';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { ChapterProgramme } from '../server/rooms/Screening.js';
import { HeroSelectGate } from '../server/rooms/StartGate.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { FakeMember } from './support/FakeMember.js';

function harness(t, options = {}) {
  const games = [];
  const server = new RoomServer({
    createGame: () => { const game = new SessionRoomGame(); games.push(game); return game; },
    createProgramme: () => new ChapterProgramme(), ...options,
  });
  t.after(() => { for (const game of games) game.end(); });
  const connect = label => { const c = new FakeMember(label); server.connect(c); return c; };
  const send = (c, m) => server.receive(c, JSON.stringify(m));
  const host = connect('host');
  send(host, { t: 'create', level: 'ch1', name: 'Host' });
  const room = server.findRoom(host.last.code);
  const guest = connect('guest');
  send(guest, { t: 'join', code: room.code, name: 'Guest' });
  return { server, send, connect, host, guest, room, games };
}

test('StartLevels derives every starting floor from chapters, without a separate list', () => {
  const catalog = new StartLevels();
  assert.deepEqual(catalog.list().map(e => e.level), CHAPTERS.flatMap(c => c.levels));
  for (const level of ['ch1', 'ch2', 'ch3', 'ch3_2f', 'ch3_roof']) assert.equal(catalog.has(level), true);
  assert.equal(catalog.has('test'), false);
  const custom = new StartLevels([{ id: 'four', level: 'four', levels: ['four', 'attic'] }]);
  assert.equal(custom.has('attic'), true);
  assert.equal(new StartLevels([{ level: 'solo' }]).has('solo'), true);
});

test('start-level rejects malformed fields, unknown story ids and non-host writes', t => {
  const parser = new MessageParser();
  for (const level of [undefined, null, 2, '', '../ch2', 'a'.repeat(33)]) {
    assert.equal(parser.parse(JSON.stringify({ t: 'start-level', level })), null);
  }
  const { send, connect, host, guest, room } = harness(t);
  const stray = connect('stray');
  send(stray, { t: 'start-level', level: 'ch2' });
  assert.equal(stray.last.code, 'no-room');
  send(guest, { t: 'start-level', level: 'ch2' });
  assert.equal(guest.last.code, 'not-host');
  for (const level of ['missing', 'test']) {
    send(host, { t: 'start-level', level });
    assert.equal(host.last.code, 'bad-level');
    assert.equal(room.level, 'ch1');
    assert.equal(room.startLevel, 'ch1');
  }
});

test('host selection is broadcast, visible to late joins, and survives host transfer', t => {
  const { send, connect, server, host, guest, room } = harness(t);
  send(host, { t: 'start-level', level: 'ch3_roof' });
  for (const c of [host, guest]) {
    assert.equal(c.last.level, 'ch3_roof');
    assert.equal(c.last.startLevel, 'ch3_roof');
    assert.deepEqual(parseServerMessage(JSON.stringify(c.last)), c.last);
  }
  const late = connect('late');
  send(late, { t: 'join', name: 'Late', code: room.code });
  assert.equal(late.last.startLevel, 'ch3_roof');
  server.disconnect(host);
  assert.equal(guest.last.host, guest.last.you);
  assert.equal(guest.last.startLevel, 'ch3_roof');
  send(guest, { t: 'start-level', level: 'ch2' });
  assert.equal(room.startLevel, 'ch2');
});

test('a story id whose scene is unavailable is refused', t => {
  const { send, host, room } = harness(t, { levels: new LevelCatalog(['ch1']) });
  send(host, { t: 'start-level', level: 'ch2' });
  assert.equal(host.last.code, 'bad-level');
  assert.equal(room.startLevel, 'ch1');
});

test('selected chapter opening follows hero select; all later states lock selection', t => {
  const { send, host, guest, room } = harness(t, { createGate: () => new HeroSelectGate() });
  send(host, { t: 'start-level', level: 'ch2' });
  send(host, { t: 'start' });
  assert.equal(room.state, 'picking');
  send(host, { t: 'start-level', level: 'ch1' });
  assert.equal(host.last.code, 'started');
  send(host, { t: 'pick', hero: 'A' });
  send(guest, { t: 'pick', hero: 'B' });
  assert.equal(room.state, 'watching');
  assert.equal(room.screening.cutscene, 'chapter2');
  send(host, { t: 'start-level', level: 'ch1' });
  assert.equal(host.last.code, 'started');
  send(host, { t: 'watched' }); send(guest, { t: 'watched' });
  assert.equal(room.state, 'playing');
  send(host, { t: 'start-level', level: 'ch1' });
  assert.equal(host.last.code, 'started');
  assert.equal(room.level, 'ch2');
});

test('chapter travel changes the current level while retry keeps the selected start', t => {
  const { send, server, host, guest, room, games } = harness(t);
  send(host, { t: 'start-level', level: 'ch2' });
  send(host, { t: 'start' });
  send(host, { t: 'watched' }); send(guest, { t: 'watched' });
  const [game] = games;
  for (let n = 0; n < 5; n++) server.tick(STEP_SECONDS);
  assert.equal(game.session.win(), true);
  server.tick(STEP_SECONDS);
  assert.equal(room.level, 'ch3');
  assert.equal(room.startLevel, 'ch2');
  assert.equal(guest.last.startLevel, 'ch2');
  send(host, { t: 'watched' }); send(guest, { t: 'watched' });
  for (let n = 0; n < 30 && !game.finished; n++) {
    for (const player of game.session.context.players) {
      if (player.damageable.alive) player.damageable.takeDamage(new DamageInfo({ amount: 9999, sourceId: 'test', targetId: player.id }));
    }
    server.tick(STEP_SECONDS);
  }
  send(host, { t: 'regroup' });
  assert.equal(room.level, 'ch2');
  assert.equal(room.startLevel, 'ch2');
  send(host, { t: 'ready', ready: true }); send(guest, { t: 'ready', ready: true });
  assert.equal(game.session.context.level.name, 'ch2');
});

for (const level of new StartLevels().list().map(e => e.level)) {
  test(`wipe and rejoin retain selected ${level}; retry has fresh health and cleared state`, t => {
    const { send, server, connect, host, guest, room, games } = harness(t);
    send(host, { t: 'start-level', level });
    send(host, { t: 'start' });
    if (room.state === 'watching') {
      assert.equal(room.screening.cutscene, CHAPTERS.find(c => c.level === level).opening);
      send(host, { t: 'watched' }); send(guest, { t: 'watched' });
    }
    assert.equal(room.state, 'playing');
    const [game] = games;
    game.cleared.add('old:barricade');
    for (let n = 0; n < 30 && !game.finished; n++) {
      for (const player of game.session.context.players) {
        if (player.damageable.alive) player.damageable.takeDamage(new DamageInfo({ amount: 9999, sourceId: 'test', targetId: player.id }));
      }
      server.tick(STEP_SECONDS);
    }
    assert.equal(game.session.state, 'game-over');
    send(host, { t: 'regroup' });
    assert.equal(room.state, 'regroup');
    assert.equal(room.level, level);
    assert.equal(room.startLevel, level);
    assert.equal(guest.last.startLevel, level);
    send(host, { t: 'start-level', level: 'ch1' });
    assert.equal(host.last.code, 'started');
    const token = guest.ofType('room').at(-1).token;
    server.disconnect(guest);
    const back = connect('back');
    send(back, { t: 'join', name: 'Guest', code: room.code, token });
    assert.equal(back.last.startLevel, level);
    send(host, { t: 'ready', ready: true });
    send(back, { t: 'ready', ready: true });
    assert.equal(room.state, 'playing');
    assert.equal(game.session.context.level.name, level);
    assert.equal(game.cleared.size, 0);
    for (const player of game.session.context.players) assert.equal(player.damageable.health, player.damageable.maxHealth);
  });
}
