import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { Room } from '../server/rooms/Room.js';
import { FakeMember } from './support/FakeMember.js';

const base = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
function level(name, target) {
  return { ...base, name, colliders: [], props: [],
    markers: [{ id: 'to_' + target, type: 'exit', x: 5, z: 0, r: 1, yaw: 90 },
      { id: name + '_med', type: 'healing', item: 'bandage', x: -3, z: 0 },
      { id: name + '_gun', type: 'weapon', item: 'rifle', x: -3, z: 3 }],
    spawns: { ...base.spawns, players: [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 2, yaw: 0 }] } };
}
function setup(t) {
  const levels = { a: level('a', 'b'), b: level('b', 'a') };
  const game = new SessionRoomGame({ now: () => 1000, loadLevel: name => levels[name], sessionOptions: { rng: () => 0.5 } });
  const room = new Room('ABCD', 'a', game);
  room.add(new FakeMember('host'), 'Ann');
  room.add(new FakeMember('guest'), 'Bo');
  room.start();
  t.after(() => game.end());
  return { game, room };
}
const ground = (game, id) => game.session.pickups.weaponPickups.pickups.find(pickup => pickup.id === id);

test('online, a floor the team walks back to keeps what was taken from it (B45)', t => {
  const { game, room } = setup(t);
  ground(game, 'a_med').swap(null);
  assert.equal(game.changeLevel(room, { target: 'b', from: 'a' }), true);
  assert.equal(ground(game, 'b_med').weapon.id, 'bandage', 'a floor never visited is dealt as usual');
  assert.equal(game.changeLevel(room, { target: 'a', from: 'b' }), true);
  assert.equal(ground(game, 'a_med').empty, true, 'the bandage taken on floor a does not come back');
  assert.equal(ground(game, 'a_gun').weapon.id, 'rifle');
  assert.deepEqual(game.writer.pickups(game.session).find(record => record.id === 'a_med'), { id: 'a_med', item: null },
    'the browsers are told the spot is empty');
});

test('online, a new chapter or a regroup deals every floor afresh (B45)', t => {
  const { game, room } = setup(t);
  ground(game, 'a_med').swap(null);
  game.changeLevel(room, { target: 'b', from: 'a' });
  game.changeLevel(room, { target: 'a', from: null }, { freshFallen: true });
  assert.equal(ground(game, 'a_med').weapon.id, 'bandage', 'moving on to a new chapter forgets the floors');
  ground(game, 'a_med').swap(null);
  game.changeLevel(room, { target: 'b', from: 'a' });
  game.start(room);
  assert.equal(game.grounds.has('a'), false, 'a regroup forgets the floors');
});
