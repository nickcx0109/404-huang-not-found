import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { FreeSpots } from '../web/js/game/FreeSpots.js';

// The seam an enemy uses to bring in other enemies (the boss's summon): ENEMY_SPAWN_REQUESTED, answered by the session.
const level = () => ({
  name: 'spawn-request-test', bounds: { w: 40, d: 40 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 15, z: 15, r: 2 }] },
  objective: { type: 'boss', spawn: 'boss', trigger: 'pad' },
  markers: [{ id: 'pad', type: 'objective', x: 0, z: -15, r: 1 }, { id: 'boss', type: 'boss_spawn', x: 0, z: 15, r: 2 }],
});

function run(events = new EventBus()) {
  const session = createSession(level(), { players: [{ id: 'p1', controller: { x: 0, z: 0, yaw: 0 } }], events });
  const spawned = [];
  session.context.events.on(EVENTS.ENEMY_SPAWNED, ({ enemy }) => spawned.push(enemy));
  const ask = (type, x, z) => {
    const request = { type, x, z, sourceId: 'enemy-x', enemy: undefined };
    session.context.events.emit(EVENTS.ENEMY_SPAWN_REQUESTED, request);
    return request;
  };
  return { session, spawned, ask };
}

test('the session answers a spawn request while playing: the enemy is in the field, announced, and handed back', t => {
  const { session, spawned, ask } = run();
  t.after(() => session.dispose());
  session.start();
  session.update(1 / 30);
  assert.equal(session.state, 'playing');
  const request = ask('runner', 3, 4);
  assert.ok(request.enemy, 'written into the request');
  assert.equal(request.enemy.type, 'runner');
  assert.deepEqual([request.enemy.position.x, request.enemy.position.y, request.enemy.position.z], [3, 0, 4]);
  assert.ok(session.context.enemies.includes(request.enemy));
  assert.deepEqual(spawned, [request.enemy], 'announced like any spawn');
  assert.equal(request.enemy.guard, null, 'no guard post');
});

test('outside play (the lobby) a spawn request is refused and nothing comes', t => {
  const { session, spawned, ask } = run();
  t.after(() => session.dispose());
  const request = ask('walker', 3, 4);
  assert.equal(request.enemy, null);
  assert.deepEqual(spawned, []);
  assert.equal(session.context.enemies.length, 0);
});

test('a disposed session no longer listens for spawn requests', () => {
  const events = new EventBus();
  const { session } = run(events);
  session.dispose();
  assert.equal(events.emit(EVENTS.ENEMY_SPAWN_REQUESTED, { type: 'walker', x: 0, z: 0, enemy: null }), 0, 'nobody answers');
});

test('FreeSpots: a point fits inside the bounds and out of colliders; spawn areas and rings give such points', () => {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  collision.add(new Aabb(-1, 0, -1, 1, 3, 1));
  let seed = 3;
  const ctx = { collision, pathFinder: { radius: 0.35, height: 1.8 }, rng: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 1 }] } } };
  assert.equal(FreeSpots.fits(ctx, 5, 5), true);
  assert.equal(FreeSpots.fits(ctx, 0, 0), false, 'in a collider');
  assert.equal(FreeSpots.fits(ctx, 9.8, 0), false, 'over the edge of the bounds');
  const spot = {};
  for (let i = 0; i < 20; i++) {
    assert.equal(FreeSpots.inSpawnArea(ctx, spot), true);
    assert.ok(Math.hypot(spot.x - 5, spot.z - 5) <= 1 + 1e-9 && spot.y === 0);
    assert.equal(FreeSpots.onRing(ctx, 0, 0, 2, 4, spot, (x, z) => x > 0), true);
    const distance = Math.hypot(spot.x, spot.z);
    assert.ok(distance >= 2 - 1e-9 && distance <= 4 + 1e-9 && spot.x > 0 && FreeSpots.fits(ctx, spot.x, spot.z));
  }
  assert.equal(FreeSpots.onRing(ctx, 0, 0, 2, 4, spot, () => false), false, 'nothing accepted');
  assert.equal(FreeSpots.inSpawnArea({ ...ctx, level: { spawns: { zombies: [] } } }, spot), false, 'no areas');
});
