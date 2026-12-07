import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { BotSquad } from '../server/game/BotSquad.js';

const STEP_MS = STEP_SECONDS * 1000;

/** A room that records what it is sent; `players` flags the AI seat with `bot: true`. */
function fakeRoom() {
  return {
    level: 'ch2',
    players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }],
    sent: [], broadcast() {}, announce() {},
    sendTo(id, message) { this.sent.push([id, message]); },
  };
}

/** A started two-seat game (ch2, no zombies for ten minutes) with a squad wired by hand. */
function startGame(t) {
  const clock = { ms: 1_000_000 };
  const game = new SessionRoomGame({ now: () => clock.ms, sessionOptions: { rng: () => 0.5 }, startGraceSeconds: 600 });
  t.after(() => game.end());
  const room = fakeRoom();
  game.start(room);
  const squad = BotSquad.forRoom(room, game.session, game.controllers, { randomFor: () => () => 0.5 });
  squad.connect({
    input: (id, message) => game.input(room, id, message),
    action: (id, message) => game.action(room, id, message),
    now: () => clock.ms,
  });
  return { game, room, squad, clock };
}

test('BotSquad lists the AI seats of a room and drops one', t => {
  const { squad } = startGame(t);
  assert.deepEqual(squad.ids, ['p2']);
  assert.equal(squad.has('p2'), true);
  assert.equal(squad.has('p1'), false);
  assert.deepEqual([...squad.brains.keys()], ['p2']);
  squad.remove('p2');
  assert.deepEqual(squad.ids, []);
});

test('BotSquad walks an AI seat to the person it follows through the normal input path', t => {
  const { game, room, squad, clock } = startGame(t);
  const person = game.controllers.get('p1');
  const bot = game.controllers.get('p2');
  // The person stands 12 m from the AI (the controller checks speed, so he is placed, not walked).
  person.x = bot.x;
  person.z = bot.z - 12;
  const ackBefore = bot.ack;
  for (let step = 0; step < 150; step++) {
    clock.ms += STEP_MS;
    squad.update(STEP_SECONDS);
    game.step(room, clock.ms);
  }
  const distance = Math.hypot(person.x - bot.x, person.z - bot.z);
  assert.ok(distance <= 6, `the AI came to ${distance.toFixed(1)} m`);
  assert.ok(bot.ack > ackBefore, 'its inputs went through the RemoteController');
});

test('BotSquad stops sending once its session is disposed or it is disposed', t => {
  const { game, room, squad, clock } = startGame(t);
  const bot = game.controllers.get('p2');
  squad.dispose();
  const ack = bot.ack;
  clock.ms += STEP_MS;
  squad.update(STEP_SECONDS);
  assert.equal(bot.ack, ack);
  assert.deepEqual(squad.ids, []);
  assert.ok(room);
});
