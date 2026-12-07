import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const STEP_MS = STEP_SECONDS * 1000;

function start(t) {
  const clock = { ms: 1_000_000 };
  const game = new SessionRoomGame({
    now: () => clock.ms, loadLevel: () => ch2, sessionOptions: { rng: () => 0.5 }, startGraceSeconds: 600,
    bots: { randomFor: () => () => 0.5 },
  });
  t.after(() => game.end());
  const room = {
    level: 'ch2', players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }],
    broadcast() {}, announce() {}, sendTo() {},
  };
  game.start(room);
  const run = (steps, each = () => {}) => {
    for (let step = 0; step < steps; step++) {
      clock.ms += STEP_MS;
      game.tick(room, STEP_SECONDS);
      each();
    }
  };
  return { game, run };
}

const knock = (game, id) => game.session.playerById(id).damageable.takeDamage(
  new DamageInfo({ amount: 1000, sourceId: 'test', targetId: id }));

test('an AI teammate walks up to a downed person and stands them up; the game goes on meanwhile', t => {
  const { game, run } = start(t);
  const revived = [];
  game.session.context.events.on(EVENTS.PLAYER_REVIVED, detail => revived.push(detail));
  run(3);
  knock(game, 'p1');
  assert.equal(game.session.playerById('p1').downed, true);
  let wasDowned = false;
  run(300, () => {
    const p1 = game.session.playerById('p1');
    if (p1.downed) wasDowned = true;
    if (p1.downed) assert.equal(game.session.state, 'playing', 'a downed person does not end the game while the AI stands');
  });
  assert.ok(wasDowned);
  assert.equal(game.session.playerById('p1').downed, false, 'back on their feet within ten seconds');
  const bot = game.session.results.find(entry => entry.id === 'p2');
  assert.equal(bot.revives, 1);
  assert.deepEqual(revived.map(({ ownerId, targetId }) => [ownerId, targetId]), [['p2', 'p1']]);
});

test('when the AI goes down too nobody is left standing and the game ends', t => {
  const { game, run } = start(t);
  run(3);
  knock(game, 'p1');
  knock(game, 'p2');
  run(1);
  assert.equal(game.session.state, 'game-over');
});
