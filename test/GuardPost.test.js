import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GuardPost } from '../web/js/enemies/GuardPost.js';
import { Walker } from '../web/js/enemies/Walker.js';

function player(id, x, z) {
  return { id, controller: { x, y: 0, z, yaw: 0 }, position: { x, y: 0, z }, damageable: { alive: true }, downed: false };
}

function field(players) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -50, maxX: 50, minZ: -200, maxZ: 50 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: [] }, markers: [] }, rng: Math.random });
  ctx.players.push(...players);
  return ctx;
}

function enemyAt(x, z, { health = 10, maxHealth = 10 } = {}) {
  return { active: true, damageable: { alive: health > 0, health, maxHealth }, position: { x, y: 0, z } };
}

test('a GuardPost holds its zombies until a player is close or one is hurt, then wakes them all and stays awake', () => {
  assert.throws(() => new GuardPost(0), RangeError);
  const post = new GuardPost(10);
  const a = enemyAt(0, 0);
  const b = enemyAt(30, 0);
  const ctx = { players: [player('p1', 0, -25)] };
  assert.equal(post.holds(a, ctx), true, '25 m away');
  ctx.players[0].position.z = -9;
  assert.equal(post.holds(a, ctx), false, 'within 10 m');
  assert.equal(post.awake, true);
  assert.equal(post.holds(b, { players: [] }), false, 'the whole group is awake now, however far the other is');

  const hurtPost = new GuardPost(10);
  const hurt = enemyAt(0, 0, { health: 5, maxHealth: 10 });
  assert.equal(hurtPost.holds(hurt, { players: [] }), false, 'a hurt zombie wakes');
  assert.equal(hurtPost.awake, true);

  const dead = { players: [{ ...player('p1', 0, 0), damageable: { alive: false } }] };
  assert.equal(new GuardPost(10).holds(enemyAt(0, 0), dead), true, 'a dead player wakes nobody');
});

test('a zombie under a GuardPost does not move or think until the post wakes', () => {
  const ctx = field([player('p1', 0, 0)]);
  let thought = 0;
  const walker = new Walker({ events: ctx.events, pathFinder: ctx.pathFinder, view: null });
  walker.brain = { update() { thought++; } };
  walker.activate('e1', { x: 0, z: -40 }, ctx);
  walker.guard = new GuardPost(10);
  walker.update(0.1, ctx);
  assert.equal(thought, 0, 'standing guard');
  ctx.players[0].position.z = -35;
  walker.update(0.1, ctx);
  assert.equal(thought, 1, 'woken by the player coming close');
  walker.activate('e2', { x: 0, z: -40 }, ctx);
  assert.equal(walker.guard, null, 'a pooled zombie reused for something else keeps no post');
});
