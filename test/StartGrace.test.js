import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { StartGrace, START_GRACE_SECONDS } from '../server/game/StartGrace.js';
import { HeldDirector } from '../web/js/game/HeldDirector.js';
import { createSession } from '../web/js/game/createSession.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));

function makeSession(t) {
  const players = ch2.spawns.players.slice(0, 2).map((spawn, index) =>
    ({ id: 'p' + (index + 1), name: 'P' + (index + 1), controller: { x: spawn.x, z: spawn.z, y: 0, yaw: 0 } }));
  const session = createSession(ch2, { players, rng: () => 0.5 });
  t.after(() => session.dispose());
  return session;
}

test('a grace of 0 seconds changes nothing', t => {
  const session = makeSession(t);
  const director = session.director;
  const grace = new StartGrace(0).install(session);
  session.start();
  session.update(1 / 30);
  assert.equal(session.director, director);
  assert.equal(grace.secondsLeft(session), 0);
});

test('a grace of 5 seconds holds the director and counts down', t => {
  const session = makeSession(t);
  const grace = new StartGrace(START_GRACE_SECONDS).install(session);
  assert.ok(session.director instanceof HeldDirector);
  session.start();
  session.update(1 / 30);
  assert.equal(grace.secondsLeft(session), 5);
  assert.equal(grace.secondsLeft(null), 0);
});

test('a grace needs a length of 0 or more seconds', () => {
  assert.throws(() => new StartGrace(-1), RangeError);
  assert.throws(() => new StartGrace(NaN), RangeError);
  assert.equal(START_GRACE_SECONDS, 5);
});
