import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { Room } from '../server/rooms/Room.js';
import { FakeMember } from './support/FakeMember.js';

const base = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
function level(name, target) {
  return { ...base, name, colliders: [], props: [], markers: [{ id: 'to_' + target, type: 'exit', x: 5, z: 0, r: 1, yaw: 90 }],
    spawns: { ...base.spawns, players: [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 2, yaw: 0 }] } };
}

function setup(t) {
  let ms = 1000;
  const levels = { a: level('a', 'b'), b: level('b', 'a') };
  const game = new SessionRoomGame({ now: () => ms, loadLevel: name => levels[name], sessionOptions: { rng: () => 0.5 } });
  const room = new Room('ABCD', 'a', game);
  const host = new FakeMember('host'), guest = new FakeMember('guest');
  room.add(host, 'Ann'); room.add(guest, 'Bo'); room.start();
  t.after(() => game.end());
  const step = (n = 1, holding = false) => {
    for (let i = 0; i < n; i++) {
      ms += 1000 * STEP_SECONDS;
      if (holding) game.action(room, 'p1', { kind: 'interact', holding: true });
      game.tick(room, STEP_SECONDS);
    }
  };
  return { game, room, host, guest, step };
}

test('a new connection that takes over a seat whose old one still looks open numbers its inputs from 1 again', t => {
  const { game, room, step } = setup(t);
  for (let seq = 1; seq <= 50; seq++) game.input(room, 'p2', { t: 'input', seq, x: 0, y: 0, z: 2, yaw: 0, pitch: 0 });
  step();
  // A reloaded page joins with its token before the server has seen the old socket close (TCP half-open).
  room.reclaim(room.describeFor('p2').token, new FakeMember('new page'));
  game.input(room, 'p2', { t: 'input', seq: 1, x: 0, y: 0, z: 2, yaw: 1, pitch: 0 });
  step();
  assert.equal(game.controllers.get('p2').yaw, 1, 'the new page drives the seat');
});

test('after a level change, a reloaded page that takes over a seat not yet seen closing is no longer held back', t => {
  const { game, room, step } = setup(t);
  Object.assign(game.controllers.get('p1'), { x: 5, z: 0 });
  step(1, true);
  assert.equal(room.level, 'b');
  room.reclaim(room.describeFor('p1').token, new FakeMember('reloaded page'));
  game.input(room, 'p1', { t: 'input', seq: 1, x: 5, y: 0, z: 0.1, yaw: 1, pitch: 0 });
  step();
  assert.equal(game.controllers.get('p1').yaw, 1, 'the reloaded page drives the seat again');
});
