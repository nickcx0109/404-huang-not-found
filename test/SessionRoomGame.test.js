import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { SessionRoomGame, levelFileLoader, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { EVENTS } from '../web/js/game/events.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { PLAYER_SPEED } from '../web/js/player/PlayerSpeed.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { FakeMember } from './support/FakeMember.js';
import { ChapterProgression } from '../web/js/level/ChapterProgression.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { REVIVE_HEALTH } from '../web/js/pickups/ReviveInteraction.js';
import { BotSeat } from '../web/js/bots/BotSeat.js';
import { BotCommand } from '../web/js/bots/BotCommand.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const STEP_MS = STEP_SECONDS * 1000;

/** A RoomServer running SessionRoomGame on a fake clock, plus helpers to drive it like the browsers would. */
function makeServer(t, gameOptions = {}) {
  const clock = { ms: 1_000_000 };
  const now = () => clock.ms;
  const games = [];
  const server = new RoomServer({
    now, levels: new LevelCatalog(['ch2', 'empty']),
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
  /** Advances the fake clock by one step, lets `each` send messages, then ticks the server. */
  const run = (steps, each = () => {}) => {
    for (let index = 0; index < steps; index++) {
      clock.ms += STEP_MS;
      each(index);
      server.tick(STEP_SECONDS);
    }
  };
  return { server, clock, games, send, connect, run };
}

/** What a browser keeps for itself: its own position and the next input seq. */
class Browser {
  constructor(connection, send) {
    this.connection = connection;
    this.send = send;
    this.seq = 0;
    this.actionSeq = 0;
  }

  get id() { return this.connection.ofType('room').at(-1).you; }

  get snapshots() { return this.connection.ofType('snapshot'); }

  get me() { return this.snapshots.at(-1).players.find(player => player.id === this.id); }

  placeAt(spawn) {
    this.x = spawn.x;
    this.z = spawn.z;
  }

  input({ x = this.x, z = this.z, yaw = 0, pitch = 0 } = {}) {
    this.x = x;
    this.z = z;
    this.send(this.connection, { t: 'input', seq: ++this.seq, x, y: 0, z, yaw, pitch });
  }

  action(kind, at, fields = {}) {
    this.send(this.connection, { t: 'action', seq: ++this.actionSeq, kind, at, ...fields });
  }
}

function startTwoPlayerGame(t, options) {
  const harness = makeServer(t, options);
  const { send, connect } = harness;
  const host = new Browser(connect('host'), send);
  send(host.connection, { t: 'create', name: 'Ann', level: 'ch2' });
  const code = host.connection.last.code;
  const guest = new Browser(connect('guest'), send);
  send(guest.connection, { t: 'join', name: 'Bo', code });
  send(host.connection, { t: 'start' });
  host.placeAt(ch2.spawns.players[0]);
  guest.placeAt(ch2.spawns.players[1]);
  return { ...harness, host, guest, room: harness.server.findRoom(code) };
}

function assertEveryMessageParses(...connections) {
  for (const connection of connections) {
    for (const message of connection.sent) {
      assert.deepEqual(parseServerMessage(JSON.stringify(message)), message, `${connection.label}: ${message.t}`);
    }
  }
}

test('only a downed player can broadcast help from their server position', t => {
  const { host, guest, games, run } = startTwoPlayerGame(t);
  run(2);
  const { session } = games[0];
  const player = session.playerById(host.id);
  const shouts = browser => browser.connection.ofType('event').filter(event => event.name === EVENTS.PLAYER_SHOUTED_HELP);

  host.action('help', 0);
  assert.equal(shouts(guest).length, 0, 'standing requests are ignored');
  player.damageable.takeDamage(new DamageInfo({ sourceId: 'zombie', targetId: host.id, amount: 100 }));
  guest.action('help', 0, { ownerId: host.id });
  assert.equal(shouts(guest).length, 0, 'the guest cannot impersonate the downed host');

  host.action('help', 0, { ownerId: guest.id, x: 999, z: 999 });
  const shout = { t: 'event', name: EVENTS.PLAYER_SHOUTED_HELP, detail: {
    ownerId: host.id,
    x: Number(player.position.x.toFixed(2)),
    z: Number(player.position.z.toFixed(2)),
  } };
  assert.deepEqual(shouts(host), [shout]);
  assert.deepEqual(shouts(guest), [shout]);
  host.action('help', 1e9);
  assert.deepEqual(shouts(guest), [shout], 'a forged timestamp cannot skip the cooldown');
  assertEveryMessageParses(host.connection, guest.connection);
});

test('the server grants aimed spread only to a standing player with a ready ADS weapon', t => {
  const { host, guest, clock, games, room, run } = startTwoPlayerGame(t);
  run(2);
  const game = games[0];
  const { session } = game;
  const player = session.playerById(host.id);
  const spreads = [];
  const mode = { fire(shot) { spreads.push(shot.spread); return null; } };
  const rifle = player.weapons.add(new Rifle(mode));
  player.weapons.switchTo(0);

  const fire = fields => {
    run(3); // 0.1 seconds between shots, past the rifle cooldown
    host.action('fire', clock.ms, fields);
  };

  fire({ aiming: true });
  fire();
  assert.deepEqual(spreads, [0.006, 0.012]);

  const botPlayer = session.playerById(guest.id);
  botPlayer.weapons.add(new Rifle(mode));
  const bot = new BotSeat(botPlayer.controller, {
    now: () => clock.ms,
    input: message => game.input(room, guest.id, message),
    action: message => game.action(room, guest.id, message),
  });
  const command = new BotCommand();
  command.switchTo = 0;
  command.secondary = true;
  bot.send(command, STEP_SECONDS);
  command.switchTo = null;
  command.fire = true;
  bot.send(command, STEP_SECONDS);
  assert.deepEqual(spreads, [0.006, 0.012, 0.012], 'bots use hip spread even when using secondary');

  player.downed = true;
  fire({ aiming: true });
  assert.equal(spreads.length, 4);
  assert.equal(spreads.at(-1), 0.012, 'downed fire uses hip spread');
  player.downed = false;
  rifle.reload(session.context);
  fire({ aiming: true });
  assert.equal(spreads.length, 4, 'no shot while reloading');

  const shotgun = new Shotgun(mode);
  player.weapons.equip(shotgun);
  fire({ aiming: true });
  assert.equal(spreads.at(-1), shotgun.createShot().spread);
  session.lose();
  fire({ aiming: true });
  assert.equal(spreads.length, 5, 'no shot when the session is over');
});

test('going down cancels the reload of a human and of a bot seat, and tells every browser', t => {
  const { host, guest, clock, games, room, run } = startTwoPlayerGame(t);
  run(2);
  const game = games[0];
  const { session } = game;
  const hostPlayer = session.playerById(host.id);
  const guestPlayer = session.playerById(guest.id);
  const mode = { fire() { return null; } };
  const hostRifle = hostPlayer.weapons.add(new Rifle(mode));
  hostPlayer.weapons.switchTo(hostPlayer.weapons.weapons.indexOf(hostRifle));
  const guestRifle = guestPlayer.weapons.add(new Rifle(mode));
  guestPlayer.weapons.switchTo(guestPlayer.weapons.weapons.indexOf(guestRifle));
  run(3);
  host.action('fire', clock.ms);
  host.action('reload', clock.ms);
  const bot = new BotSeat(guestPlayer.controller, {
    now: () => clock.ms,
    input: message => game.input(room, guest.id, message),
    action: message => game.action(room, guest.id, message),
  });
  guestRifle.ammo = guestRifle.magazine - 5;
  const command = new BotCommand();
  command.reload = true;
  bot.send(command, STEP_SECONDS);
  assert.equal(hostRifle.reloading, true);
  assert.equal(guestRifle.reloading, true);
  const counts = [hostRifle, guestRifle].map(rifle => [rifle.ammo, rifle.reserve]);
  for (const player of [hostPlayer, guestPlayer]) {
    player.damageable.takeDamage(new DamageInfo({ sourceId: 'zombie', targetId: player.id, amount: 100 }));
  }
  run(2);
  assert.equal(hostRifle.reloading, false);
  assert.equal(guestRifle.reloading, false);
  assert.equal(host.me.reloading, false);
  const cancelled = guest.connection.ofType('event').filter(event => event.name === EVENTS.WEAPON_RELOADED && event.detail.interrupted);
  for (const id of [host.id, guest.id]) {
    assert.ok(cancelled.some(event => event.detail.ownerId === id && event.detail.cancelled === true), `${id}: cancelled reload relayed`);
  }
  run(120);
  assert.deepEqual([hostRifle, guestRifle].map(rifle => [rifle.ammo, rifle.reserve]), counts);
  assertEveryMessageParses(host.connection, guest.connection);
});

test('two players start ch2: they stand on their spawns and get 20 snapshots per second of game time', t => {
  const { host, guest, room, run } = startTwoPlayerGame(t);
  assert.equal(room.state, 'playing');
  run(90);
  for (const browser of [host, guest]) {
    assert.equal(browser.snapshots.length, 60, `${browser.connection.label}: 3 s at 20 per second`);
    const ticks = browser.snapshots.map(snapshot => snapshot.tick);
    assert.deepEqual(ticks.slice(0, 4), [2, 3, 5, 6], 'two snapshots every three steps');
  }
  const last = host.snapshots.at(-1);
  assert.equal(last.state, 'playing');
  assert.equal(last.ack, -1, 'no input yet');
  assert.deepEqual(last.players.map(player => [player.id, player.x, player.z]),
    [['p1', ch2.spawns.players[0].x, ch2.spawns.players[0].z], ['p2', ch2.spawns.players[1].x, ch2.spawns.players[1].z]]);
  assertEveryMessageParses(host.connection, guest.connection);
});

test('inputs move the players, acks follow each player\'s own seq, and a teleport is clamped', t => {
  const { host, guest, run } = startTwoPlayerGame(t);
  const stride = PLAYER_SPEED.walk * STEP_SECONDS;
  run(30, () => {
    host.input({ z: host.z - stride });
    guest.input({ z: guest.z - stride, yaw: 0.25 });
    guest.input({ z: guest.z, yaw: 0.25 }); // the guest sends twice as many, so the acks differ
  });
  assert.equal(host.snapshots.at(-1).ack, 30);
  assert.equal(guest.snapshots.at(-1).ack, 60);
  assert.ok(Math.abs(host.me.z - host.z) < 0.011, `host z ${host.me.z} follows ${host.z}`);
  assert.ok(Math.abs(guest.me.z - guest.z) < 0.011);
  assert.equal(guest.me.yaw, 0.25);
  const hostSeen = host.snapshots.at(-1).players.find(player => player.id === 'p2');
  assert.deepEqual([hostSeen.x, hostSeen.z], [guest.me.x, guest.me.z], 'everyone sees the same positions');

  const before = { x: host.me.x, z: host.me.z };
  run(1, () => host.input({ x: host.x + 20 }));
  const moved = Math.hypot(host.me.x - before.x, host.me.z - before.z);
  const allowance = PLAYER_SPEED.sprint * STEP_SECONDS * 1.5 + 0.5;
  assert.ok(moved <= allowance + 0.01, `moved ${moved} m, at most ${allowance}`);
  assert.ok(host.x - host.me.x > 19, 'the snapshot carries the server position, far from the claimed one');
  assertEveryMessageParses(host.connection, guest.connection);
});

test('zombies appear near the players, a fire action shoots, and every message parses on the client', t => {
  // Players who stand still for 30 s must survive to shoot afterwards.
  const difficulty = new Difficulty({ count: 10, speed: 2, damage: 0.001 });
  const { host, guest, run, clock } = startTwoPlayerGame(t, { sessionOptions: { rng: () => 0.5, difficulty } });
  run(30 * 30);
  const withZombies = host.snapshots.find(snapshot => snapshot.enemies.length > 0);
  assert.ok(withZombies, 'zombies show up within 30 s');
  for (const snapshot of host.snapshots) {
    for (const enemy of snapshot.enemies) {
      const distance = Math.min(...snapshot.players.map(player => Math.hypot(player.x - enemy.x, player.z - enemy.z)));
      assert.ok(distance <= 60, `zombie ${enemy.id} is ${distance} m from the nearest player`);
    }
  }
  assert.ok(host.connection.ofType('event').some(event => event.name === EVENTS.WAVE_STARTED));

  run(1, () => host.action('fire', clock.ms - 50));
  run(2); // the next snapshot is due within two steps
  const fired = guest.connection.ofType('event').filter(event => event.name === EVENTS.WEAPON_FIRED);
  assert.equal(fired.length, 1, 'the guest hears the host\'s shot');
  assert.deepEqual(Object.keys(fired[0].detail), ['ownerId', 'weaponId', 'ammo', 'reserve', 'hit']);
  assert.equal(fired[0].detail.ownerId, 'p1');
  assert.equal(host.me.ammo, 11);
  assertEveryMessageParses(host.connection, guest.connection);
});

test('an online player can cancel a wind-up by switching and start a fresh one', t => {
  const { host, guest, run, clock, games } = startTwoPlayerGame(t);
  run(2);
  const game = games.at(-1);
  const { controller } = game.session.playerById(guest.id);
  const enemy = game.session.spawnEnemy('walker', { x: controller.x, z: controller.z - 2 });
  enemy.brain.update = () => {};
  enemy.damageable.health = 200;
  const fired = () => host.connection.ofType('event').filter(event => event.name === EVENTS.WEAPON_FIRED);

  guest.action('switch', clock.ms, { index: 2 });
  guest.action('fire', clock.ms);
  run(5);
  assert.ok(guest.me.windupLeft > 0);
  guest.action('switch', clock.ms, { index: 1 });
  guest.action('switch', clock.ms, { index: 2 });
  guest.action('fire', clock.ms);
  run(20, step => {
    if (step === 6) guest.action('fire', clock.ms);
  });
  assert.equal(enemy.damageable.health, 200);
  assert.equal(fired().length, 0);
  run(1);
  assert.equal(enemy.damageable.health, 170);
  assert.equal(fired().length, 1);
  run(25);
  assert.equal(fired().length, 1);
});

test('a bot can charge and land a bat strike through the online seat actions', t => {
  const { host, guest, run, clock, games, room } = startTwoPlayerGame(t);
  run(2);
  const game = games.at(-1);
  const player = game.session.playerById(guest.id);
  const { controller } = player;
  const enemy = game.session.spawnEnemy('walker', { x: controller.x, z: controller.z - 2 });
  enemy.brain.update = () => {};
  enemy.damageable.health = 200;
  const fired = () => host.connection.ofType('event').filter(event => event.name === EVENTS.WEAPON_FIRED);
  const bot = new BotSeat(controller, {
    now: () => clock.ms,
    input: message => game.input(room, guest.id, message),
    action: message => game.action(room, guest.id, message),
  });
  const command = new BotCommand();
  command.switchTo = 2;
  command.fire = true;
  bot.send(command, STEP_SECONDS);
  run(20);
  assert.equal(enemy.damageable.health, 200);
  assert.equal(fired().length, 0);
  assert.ok(guest.me.windupLeft > 0 && guest.me.windupLeft < 0.1);
  run(1);
  assert.equal(enemy.damageable.health, 170);
  assert.equal(fired().length, 1, 'the other player receives just the actual swing');
  assert.deepEqual(fired()[0].detail, {
    ownerId: guest.id, weaponId: 'bat', ammo: null, reserve: null, hit: { targetId: enemy.id, hitPart: 'body' },
  });
  run(2);
  assert.equal(guest.me.windupLeft, undefined);
  assertEveryMessageParses(host.connection, guest.connection);
});

test('a player who leaves mid-game is taken out of the run and the other keeps playing', t => {
  const { host, guest, room, run, send, games } = startTwoPlayerGame(t);
  run(30);
  send(guest.connection, { t: 'leave' });
  const [game] = games;
  assert.deepEqual(game.session.context.players.map(player => player.id), ['p1']);
  assert.equal(game.controllers.has('p2'), false);
  const count = host.snapshots.length;
  const guestCount = guest.snapshots.length;
  run(30, () => host.input({ z: host.z - 0.1 }));
  assert.equal(host.snapshots.length, count + 20);
  assert.equal(guest.snapshots.length, guestCount, 'nothing more for the one who left');
  assert.deepEqual(host.snapshots.at(-1).players.map(player => player.id), ['p1']);
  assert.equal(host.snapshots.at(-1).state, 'playing');
  assert.equal(room.state, 'playing');

  send(host.connection, { t: 'leave' });
  assert.equal(game.session, null, 'the last one out ends the session');
});

test('a level that fails to load or has no spawns keeps the room in the lobby with start-failed', t => {
  for (const loadLevel of [
    () => { throw new Error('missing file'); },
    () => ({ ...ch2, spawns: { players: [], zombies: [] } }),
  ]) {
    const { send, connect, server } = makeServer(t, { loadLevel });
    const host = connect('host');
    send(host, { t: 'create', name: 'Ann', level: 'ch2' });
    const room = server.findRoom(host.last.code);
    room.logger = { error() {} }; // the failure is expected; keep the test output quiet
    send(host, { t: 'start' });
    assert.deepEqual(host.last, { t: 'error', code: 'start-failed' });
    assert.equal(room.state, 'lobby');
  }
});

test('a third player starts on the third spawn; ids past the spawn list reuse the last one', t => {
  const game = new SessionRoomGame({ loadLevel: () => ch2, now: () => 0, sessionOptions: { rng: () => 0.5 } });
  t.after(() => game.end());
  const room = { level: 'ch2', players: [{ id: 'p3', name: 'C' }, { id: 'p9', name: 'D' }], broadcast() {}, sendTo() {} };
  assert.equal(game.start(room), true);
  const [third, ninth] = ['p3', 'p9'].map(id => game.controllers.get(id));
  assert.deepEqual([third.x, third.z], [ch2.spawns.players[2].x, ch2.spawns.players[2].z]);
  assert.deepEqual([ninth.x, ninth.z], [ch2.spawns.players.at(-1).x, ch2.spawns.players.at(-1).z]);
});

test('levelFileLoader reads web/levels/<name>.json', () => {
  assert.equal(levelFileLoader()('ch2').name, ch2.name);
  assert.throws(() => levelFileLoader()('no-such-level'));
});

test('a late ticker catches up a few steps at once, stamped one step apart for shot rewind', t => {
  const clock = { ms: 10_000 };
  const game = new SessionRoomGame({ loadLevel: () => ch2, now: () => clock.ms, sessionOptions: { rng: () => 0.5 } });
  t.after(() => game.end());
  const room = { level: 'ch2', players: [{ id: 'p1', name: 'A' }], broadcast() {}, sendTo() {} };
  game.start(room);
  game.tick(room, STEP_SECONDS * 3 + 0.001);
  assert.equal(game.tickCount, 3);
  const times = game.history.frames.map(frame => frame.time);
  assert.deepEqual(times.map(time => Math.round(time - times[0])), [0, 33, 67]);
  assert.equal(times.at(-1), clock.ms);
  game.tick(room, 10);
  assert.equal(game.tickCount, 8, 'at most five steps per tick; the rest is dropped');
});

test('a team that regroups after the game is over on a level outside the story plays it again from the spawns', t => {
  // No chapters: the won game stays on its result screen, and a regroup has no first chapter to go back to.
  const { host, guest, room, run, send, games } = startTwoPlayerGame(t, { progression: new ChapterProgression(new ChapterCatalog()) });
  run(30, () => host.input({ z: host.z - 0.3 }));
  const [game] = games;
  const first = game.session;
  assert.equal(game.finished, false);
  send(guest.connection, { t: 'regroup' });
  assert.equal(guest.connection.last.code, 'not-over', 'no regrouping mid-game');
  assert.equal(first.win(), true);
  assert.equal(game.finished, true);
  run(3);
  send(guest.connection, { t: 'regroup' });
  assert.equal(room.state, 'regroup');
  assert.equal(game.session, null, 'the finished run is gone');
  const count = host.snapshots.length;
  run(10);
  assert.equal(host.snapshots.length, count, 'no snapshots while the team regroups');
  send(host.connection, { t: 'ready', ready: true });
  send(guest.connection, { t: 'ready', ready: true });
  assert.equal(room.state, 'playing');
  assert.notEqual(game.session, first);
  assert.equal(room.level, 'ch2');
  const seqBefore = host.seq;
  host.placeAt(ch2.spawns.players[0]);
  run(30);
  const again = host.snapshots.at(-1);
  assert.equal(again.state, 'playing');
  assert.deepEqual(again.players.map(player => [player.id, player.x, player.z]),
    [['p1', ch2.spawns.players[0].x, ch2.spawns.players[0].z], ['p2', ch2.spawns.players[1].x, ch2.spawns.players[1].z]]);
  run(10, () => host.input({ z: host.z - 0.1 }));
  assert.ok(host.snapshots.at(-1).ack > seqBefore, 'the page keeps numbering its inputs on, and the new run takes them');
  assert.ok(host.seq > seqBefore && seqBefore > 0);
  assert.ok(host.snapshots.at(-1).players[0].z < ch2.spawns.players[0].z, 'the player moves again');
  assertEveryMessageParses(host.connection, guest.connection);
});

test('a team that dies in chapter 2 retries its selected chapter 2 after reconnecting with the same seats', t => {
  const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
  const { server, host, guest, room, run, send, connect, games } = startTwoPlayerGame(t);
  run(5);
  const [game] = games;
  for (let hit = 0; hit < 30 && !game.finished; hit++) {
    for (const player of game.session.context.players) {
      if (player.damageable.alive) player.damageable.takeDamage(new DamageInfo({ amount: 9999, sourceId: 'test', targetId: player.id }));
    }
    run(1);
  }
  assert.equal(game.session.state, 'game-over');
  send(host.connection, { t: 'regroup' });
  for (const browser of [host, guest]) {
    const told = browser.connection.ofType('room').at(-1);
    assert.equal(told.state, 'regroup');
    assert.equal(told.level, 'ch2', 'every page is told the level the team starts over on');
  }
  // Each page loads chapter 2: its connection closes and a new one takes the seat back with the token.
  const reload = browser => {
    const { code, token } = browser.connection.ofType('room').at(-1);
    server.disconnect(browser.connection);
    const next = new Browser(connect(browser.connection.label + '-ch2'), send);
    send(next.connection, { t: 'join', name: 'x', code, token });
    return next;
  };
  const hostAgain = reload(host);
  assert.equal(server.findRoom(room.code), room, 'the room outlives the moment nobody is connected');
  const guestAgain = reload(guest);
  assert.deepEqual([hostAgain.id, guestAgain.id], ['p1', 'p2']);
  assert.equal(guestAgain.connection.ofType('room').at(-1).state, 'regroup');
  assert.equal(room.players.some(player => player.away), false);
  send(hostAgain.connection, { t: 'ready', ready: true });
  send(guestAgain.connection, { t: 'ready', ready: true });
  assert.equal(room.state, 'playing');
  assert.equal(room.level, 'ch2');
  hostAgain.placeAt(ch2.spawns.players[0]);
  run(10);
  const snapshot = hostAgain.snapshots.at(-1);
  assert.equal(snapshot.level, 'ch2');
  assert.equal(snapshot.state, 'playing');
  for (const player of game.session.context.players) assert.equal(player.damageable.health, player.damageable.maxHealth);
  assertEveryMessageParses(hostAgain.connection, guestAgain.connection);
});

test('a won chapter leads the team straight on to the next one; who stood keeps their health, the fallen arrive as if revived', t => {
  const { host, room, run, games } = startTwoPlayerGame(t);
  run(5);
  const [game] = games;
  const [p1, p2] = game.session.context.players;
  p1.damageable.health = 40;
  const rifle = new Rifle();
  rifle.ammo = 8;
  rifle.reserve = 24;
  p2.weapons.equip(rifle);
  p2.damageable.takeDamage(new DamageInfo({ amount: 10_000, sourceId: 'test', targetId: p2.id }));
  const first = game.session;
  assert.equal(first.win(), true);
  run(1);
  assert.equal(room.level, 'ch3', 'chapter 2 leads to chapter 3');
  assert.equal(room.state, 'playing');
  assert.notEqual(game.session, first);
  const [q1, q2] = game.session.context.players;
  assert.equal(q1.damageable.health, 40, 'carried');
  assert.equal(q2.damageable.health, REVIVE_HEALTH, 'revived');
  assert.equal(q2.downed, false);
  assert.equal(q2.weapons.current.id, 'rifle');
  assert.equal(q2.weapons.current.ammo, 8);
  assert.equal(q2.weapons.current.reserve, 24);
  assert.ok(host.connection.ofType('event').some(message => message.name === 'level.changed' && message.detail.level === 'ch3'));
  run(5);
  assert.equal(room.level, 'ch3', 'it moves on once');
});

test('the next chapter goes on counting the run: kills and the result rows include the chapter before (G98)', t => {
  const { host, run, games } = startTwoPlayerGame(t);
  run(5);
  const [game] = games;
  const events = game.session.context.events;
  events.emit(EVENTS.KILL_RECORDED, { killerId: 'p1', weaponId: 'pistol', enemyId: 'z1' });
  events.emit(EVENTS.KILL_RECORDED, { killerId: 'p2', weaponId: 'pistol', enemyId: 'z2' });
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId: 'pistol', ammo: 5, reserve: 10, hit: { targetId: 'z1', hitPart: 'head', distance: 3 } });
  game.session.kills = 2;
  assert.equal(game.session.win(), true);
  run(1);
  const next = game.session;
  assert.equal(next.runKills, 2, 'the earlier chapter\'s kills are counted');
  next.context.events.emit(EVENTS.KILL_RECORDED, { killerId: 'p1', weaponId: 'pistol', enemyId: 'z3' });
  next.kills = 1;
  assert.deepEqual(next.results.map(row => [row.id, row.kills]), [['p1', 2], ['p2', 1]]);
  assert.deepEqual(next.results.map(row => [row.id, row.shots, row.hits]), [['p1', 1, 1], ['p2', 0, 0]], 'gun shots and hits ride along (G124)');
  run(1);
  assert.equal(host.snapshots.at(-1).kills, 3, 'the snapshot carries the whole run\'s kills');
});

test('the snapshots of a finished run carry each player\'s grade and score, and nothing graded before it (G124)', t => {
  const { host, run, games } = startTwoPlayerGame(t);
  run(5);
  const [game] = games;
  assert.equal(host.snapshots.at(-1).stats, undefined, 'nothing while playing');
  game.session.context.events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId: 'pistol', ammo: 5, reserve: 10, hit: null });
  for (const player of game.session.context.players) {
    player.damageable.takeDamage(new DamageInfo({ amount: 999, sourceId: 'z', targetId: player.id }));
  }
  run(2);
  assert.equal(game.session.state, 'game-over');
  const { stats } = host.snapshots.at(-1);
  assert.equal(stats.length, 2);
  for (const row of stats) {
    assert.match(row.grade, /^[SABCD]$/);
    assert.ok(Number.isInteger(row.score) && row.score >= 0 && row.score <= 100);
    // Shots and hits are display numbers for the result screen's accuracy (results-lab): sent as whole counts, hits never above shots.
    assert.ok(Number.isInteger(row.shots) && Number.isInteger(row.hits) && row.hits <= row.shots);
  }
});
