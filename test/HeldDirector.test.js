import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HeldDirector } from '../web/js/game/HeldDirector.js';
import { WaveDirector } from '../web/js/game/WaveDirector.js';
import { createSession } from '../web/js/game/createSession.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));

function fakeInner(calls) {
  return {
    remaining: 0, openEnded: false, breakSeconds: 6, settings: { x: 1 },
    start() { this.remaining = 3; calls.push('start'); },
    update() { calls.push('update'); },
    nextSpawn(ctx, result) { calls.push('spawn'); result.type = 'walker'; return true; },
    nextReclaim() { return 'stray'; },
  };
}

test('a held director starts and passes its fields through but brings nothing before the release', () => {
  const calls = [];
  const inner = fakeInner(calls);
  const held = new HeldDirector(inner, 5);
  const ctx = { time: 0 };
  assert.ok(held instanceof WaveDirector);
  held.start(1, ctx);
  assert.equal(held.remaining, 3);
  ctx.time = 4.9;
  held.update(0.1, ctx);
  const result = {};
  assert.equal(held.nextSpawn(ctx, result), false);
  assert.deepEqual(calls, ['start']);
  assert.equal(held.nextReclaim(ctx), 'stray');
  assert.equal(held.openEnded, false);
  assert.equal(held.breakSeconds, 6);
  assert.deepEqual(held.settings, { x: 1 });
  held.remaining = 2;
  assert.equal(inner.remaining, 2);
});

test('from the release on the wrapped director is clocked and asked for spawns', () => {
  const calls = [];
  const held = new HeldDirector(fakeInner(calls), 5);
  const ctx = { time: 5 };
  held.update(0.1, ctx);
  const result = {};
  assert.equal(held.nextSpawn(ctx, result), true);
  assert.equal(result.type, 'walker');
  assert.deepEqual(calls, ['update', 'spawn']);
});

test('secondsLeft counts whole seconds down to 0', () => {
  const held = new HeldDirector(fakeInner([]), 5);
  const left = time => held.secondsLeft({ time });
  assert.deepEqual([0.0333, 4.0, 4.5, 5, 7].map(left), [5, 1, 1, 0, 0]);
});

test('a held director needs a director and a finite time', () => {
  assert.throws(() => new HeldDirector(null, 5), TypeError);
  assert.throws(() => new HeldDirector(fakeInner([]), NaN), RangeError);
});

test('in a real session no zombie exists for five seconds, then they come', t => {
  const players = ch2.spawns.players.slice(0, 2).map((spawn, index) =>
    ({ id: 'p' + (index + 1), name: 'P' + (index + 1), controller: { x: spawn.x, z: spawn.z, y: 0, yaw: 0 } }));
  const session = createSession(ch2, { players, rng: () => 0.5 });
  t.after(() => session.dispose());
  session.director = new HeldDirector(session.director, session.context.time + 5);
  session.start();
  for (let step = 0; step < 149; step++) session.update(1 / 30);
  assert.equal(session.state, 'playing');
  assert.equal(session.context.enemies.length, 0);
  assert.equal(session.wave, 1);
  for (let step = 0; step < 10; step++) session.update(1 / 30);
  assert.ok(session.context.enemies.length > 0);
});
