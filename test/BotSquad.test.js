import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { BotSquad } from '../server/game/BotSquad.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { REVIVE_HEALTH } from '../web/js/pickups/ReviveInteraction.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const STEP_MS = STEP_SECONDS * 1000;

/** A room that records what it is sent; `players` flags the AI seat with `bot: true`. */
function fakeRoom() {
  return {
    level: 'ch2',
    players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }],
    sent: [], events: [], broadcast(message) { this.events.push(message); }, announce() {},
    sendTo(id, message) { this.sent.push([id, message]); },
  };
}

/** A started two-seat game (ch2, no zombies for ten minutes): p1 a person, p2 an AI played by game.squad. */
function startGame(t) {
  const clock = { ms: 1_000_000 };
  const game = new SessionRoomGame({
    now: () => clock.ms, loadLevel: () => ch2, sessionOptions: { rng: () => 0.5 }, startGraceSeconds: 600,
    bots: { randomFor: () => () => 0.5 },
  });
  t.after(() => game.end());
  const room = fakeRoom();
  game.start(room);
  const run = steps => {
    for (let step = 0; step < steps; step++) {
      clock.ms += STEP_MS;
      game.tick(room, STEP_SECONDS);
    }
  };
  return { game, room, clock, run };
}

test('the game builds a squad for the AI seats of the room', t => {
  const { game } = startGame(t);
  assert.ok(game.squad instanceof BotSquad);
  assert.deepEqual(game.squad.ids, ['p2']);
  assert.equal(game.squad.has('p1'), false);
  assert.deepEqual([...game.squad.brains.keys()], ['p2']);
});

test('an AI seat walks to the person it follows through the normal input path', t => {
  const { game, run } = startGame(t);
  const person = game.controllers.get('p1');
  const bot = game.controllers.get('p2');
  // The person stands 12 m from the AI (the controller checks speed, so he is placed, not walked).
  person.x = bot.x;
  person.z = bot.z - 12;
  const ackBefore = bot.ack;
  run(150);
  const distance = Math.hypot(person.x - bot.x, person.z - bot.z);
  assert.ok(distance <= 6, `the AI came to ${distance.toFixed(1)} m`);
  assert.ok(bot.ack > ackBefore, 'its inputs went through the RemoteController');
});

test('no snapshot is built for an AI seat', t => {
  const { room, run } = startGame(t);
  run(60);
  assert.ok(room.sent.length > 0);
  assert.deepEqual([...new Set(room.sent.map(([id]) => id))], ['p1']);
});

test('changeLevel takes the squad along and never holds an AI seat back', t => {
  const { game, room, run } = startGame(t);
  run(5);
  const first = game.squad;
  assert.equal(game.changeLevel(room, { target: 'ch2', from: null }), true);
  assert.notEqual(game.squad, first, 'a new squad for the new run');
  assert.equal(game.squad.has('p2'), true);
  assert.equal(game.reloading.has('p2'), false);
  assert.equal(game.reloading.has('p1'), true, 'the person’s page still has to reload');
  const person = game.controllers.get('p1');
  const bot = game.controllers.get('p2');
  person.x = bot.x;
  person.z = bot.z - 12;
  const before = { x: bot.x, z: bot.z };
  run(60);
  assert.ok(Math.hypot(bot.x - before.x, bot.z - before.z) > 1, 'the AI moves on the new floor');
});

test('a fallen AI seat arrives in the next chapter with REVIVE_HEALTH', t => {
  const { game, room, run } = startGame(t);
  run(5);
  const bot = game.session.playerById('p2');
  bot.damageable.takeDamage(new DamageInfo({ amount: 10_000, sourceId: 'test', targetId: 'p2' }));
  assert.equal(bot.downed, true);
  game.session.win();
  run(1);
  assert.notEqual(game.session.playerById('p2'), bot, 'a new session for the next chapter');
  assert.equal(game.session.playerById('p2').damageable.health, REVIVE_HEALTH);
  assert.equal(game.session.playerById('p2').downed, false);
});

test('end drops the squad and a restart builds it again', t => {
  const { game, room } = startGame(t);
  game.end(room);
  assert.equal(game.squad, null);
  game.start(room);
  assert.deepEqual(game.squad.ids, ['p2']);
});

test('a seat that leaves is dropped from the squad and the session', t => {
  const { game, room } = startGame(t);
  game.memberLeft(room, 'p2');
  assert.equal(game.squad.has('p2'), false);
  assert.equal(game.session.playerById('p2'), undefined);
});
