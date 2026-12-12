import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { ChapterProgramme } from '../server/rooms/Screening.js';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { OnlineScreening } from '../web/js/play/OnlineScreening.js';
import { FakeMember } from './support/FakeMember.js';

/** Two people play a chapter on the real room game with the story's openings; `win()` wins the chapter. */
function setup(t, level) {
  const clock = { ms: 1_000_000 };
  const now = () => clock.ms;
  const games = [];
  const server = new RoomServer({ now, levels: new LevelCatalog(['ch1', 'ch2', 'ch3']),
    createProgramme: () => new ChapterProgramme(),
    createGame: () => { const game = new SessionRoomGame({ now, sessionOptions: { rng: () => 0.5 } }); games.push(game); return game; } });
  t.after(() => { for (const game of games) game.end(); });
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  const connect = label => { const member = new FakeMember(label); server.connect(member); return member; };
  const run = steps => { for (let i = 0; i < steps; i++) { clock.ms += STEP_SECONDS * 1000; server.tick(STEP_SECONDS); } };
  const host = connect('host');
  send(host, { t: 'create', name: 'Ann', level });
  const code = host.last.code;
  const guest = connect('guest');
  send(guest, { t: 'join', name: 'Bo', code });
  send(host, { t: 'start' });
  const room = server.findRoom(code);
  const finish = () => { send(host, { t: 'watched' }); send(guest, { t: 'watched' }); };
  return { server, send, run, host, guest, room, game: games[0], finish, clock, connect, code };
}

test('winning a chapter makes the whole team watch the next chapter\'s opening before its level plays', t => {
  const { host, guest, room, game, run, send, finish } = setup(t, 'ch2');
  assert.equal(room.state, 'watching', 'chapter 2 opens with its own cutscene');
  finish();
  assert.equal(room.state, 'playing');
  run(5);
  const first = game.session;
  assert.equal(first.win(), true);
  run(1);
  assert.equal(room.level, 'ch3');
  assert.equal(room.state, 'watching');
  assert.notEqual(game.session, first, 'the next level is already built');
  for (const member of [host, guest]) {
    const message = member.ofType('room').at(-1);
    assert.equal(message.state, 'watching');
    assert.equal(message.level, 'ch3');
    assert.equal(message.cutscene, 'chapter3');
    assert.equal(OnlineScreening.holds(message), true, 'the page that won plays it before moving on');
    assert.equal(member.sent.filter(entry => entry.t === 'room' && entry.level === 'ch3' && entry.state === 'playing').length, 0);
  }
  // Nothing happens in the new level while the team watches.
  const ticks = game.tickCount;
  const snapshots = host.ofType('snapshot').length;
  run(30);
  assert.equal(game.tickCount, ticks);
  assert.equal(host.ofType('snapshot').length, snapshots);

  // One skips (the others are told), the other watches: then the level plays.
  send(host, { t: 'skip' });
  assert.equal(guest.ofType('room').at(-1).players.find(player => player.name === 'Ann').skipped, true);
  assert.equal(room.state, 'watching');
  send(guest, { t: 'watched' });
  assert.equal(room.state, 'playing');
  run(3);
  assert.ok(host.ofType('snapshot').at(-1).level === 'ch3');
  assert.ok(game.tickCount > ticks);
  for (const member of [host, guest]) for (const message of member.sent) assert.deepEqual(parseServerMessage(JSON.stringify(message)), message);
});

test('a page that reloads or reconnects during the next opening watches it again; a dropped one is not waited for', t => {
  const { host, guest, room, game, run, send, finish, server } = setup(t, 'ch2');
  finish();
  run(5);
  game.session.win();
  run(1);
  assert.equal(room.state, 'watching');
  send(host, { t: 'watched' });
  const token = guest.ofType('room').at(-1).token;
  // The guest's connection drops: the host has watched and nobody else is connected, so play goes on.
  server.disconnect(guest);
  assert.equal(room.state, 'playing');
  const back = new FakeMember('back');
  server.connect(back);
  send(back, { t: 'join', name: 'Bo', code: room.code, token });
  assert.equal(back.ofType('room').at(-1).level, 'ch3');
  run(2);
  assert.ok(back.ofType('snapshot').length > 0, 'the returned seat is in the new level');
});

test('a dropped viewer who comes back during the opening has to watch or skip it', t => {
  const { host, guest, room, game, run, send, finish, server } = setup(t, 'ch2');
  finish();
  run(5);
  game.session.win();
  run(1);
  const token = guest.ofType('room').at(-1).token;
  server.disconnect(guest);
  assert.equal(room.state, 'watching', 'the host has not watched yet');
  const back = new FakeMember('back');
  server.connect(back);
  send(back, { t: 'join', name: 'Bo', code: room.code, token });
  assert.equal(back.ofType('room').at(-1).state, 'watching');
  send(host, { t: 'watched' });
  assert.equal(room.state, 'watching', 'the returned seat is waited for');
  send(back, { t: 'skip' });
  assert.equal(room.state, 'playing');
});

test('an opening nobody finishes ends at its limit and the paused game goes on', t => {
  const { room, game, run, finish, clock, server } = setup(t, 'ch2');
  finish();
  run(5);
  game.session.win();
  run(1);
  assert.equal(room.state, 'watching');
  clock.ms += 200_000;
  server.tick(STEP_SECONDS);
  server.tick(STEP_SECONDS);
  clock.ms += 200_000;
  server.tick(STEP_SECONDS);
  assert.equal(room.state, 'playing');
});

test('a floor change inside a chapter does not play that chapter\'s opening again', () => {
  const programme = new ChapterProgramme();
  assert.equal(programme.cutsceneFor('ch3_2f'), null);
  assert.equal(programme.cutsceneFor('ch3_roof'), null);
});

test('chapter 1 leads on to chapter 2\'s opening by its name in chapters.js', t => {
  const { room, game, run, finish, host } = setup(t, 'ch1');
  finish();
  run(5);
  game.session.win();
  run(1);
  assert.equal(room.level, 'ch2');
  assert.equal(host.ofType('room').at(-1).cutscene, 'chapter2');
});
