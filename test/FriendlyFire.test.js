import test from 'node:test';
import assert from 'node:assert/strict';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { Revolver } from '../web/js/weapons/Revolver.js';
import { Shotgun } from '../web/js/weapons/Shotgun.js';
import { Sniper } from '../web/js/weapons/Sniper.js';
import { Bat } from '../web/js/weapons/Bat.js';
import { Chainsaw } from '../web/js/weapons/Chainsaw.js';

function arena(t, weapon, { x = 0, z = -3 } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(), rng: () => 0 });
  const player = new CombatPlayer('shooter', { x: 0, z: 0 }, ctx.events);
  const mate = new CombatPlayer('mate', { x, z }, ctx.events);
  ctx.players.push(player, mate);
  player.weapons.add(weapon);
  player.aimInto(ctx.aim);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const director = { openEnded: true, start() {}, update() {}, nextSpawn: () => false };
  const session = new GameSession(ctx, { factory, director });
  t.after(() => session.dispose());
  session.start();
  session.update(0);
  const fire = () => ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: player.id });
  const hits = [];
  ctx.events.on(EVENTS.WEAPON_FIRED, detail => hits.push(detail.hit));
  return { ctx, player, mate, fire, hits, session };
}

test('a standing teammate takes body damage and stops a bullet at head height', t => {
  const { player, mate, fire, hits, session } = arena(t, new Revolver());
  const enemy = session.spawnEnemy('walker', { x: 0, z: -5 });
  fire();
  assert.equal(player.damageable.health, 100, 'the shooter is skipped');
  assert.equal(mate.damageable.health, 55);
  assert.equal(enemy.damageable.health, 68);
  assert.deepEqual(hits[0], { targetId: mate.id, hitPart: 'body', distance: 2.65 });
});

test('a wall shields a teammate, and a downed teammate does not block a bullet', t => {
  const { ctx, player, mate, fire, hits, session } = arena(t, new Revolver());
  ctx.collision.add(new Aabb(-1, 0, -2.1, 1, 2, -2));
  fire();
  assert.equal(mate.damageable.health, 100);
  assert.equal(hits[0], null);
  ctx.collision.boxes.length = 0;
  session.resolveDamage(new DamageInfo({ amount: 200, sourceId: player.id, targetId: mate.id }));
  const enemy = session.spawnEnemy('walker', { x: 0, z: -5 });
  ctx.time += 1;
  fire();
  assert.equal(mate.damageable.health, 0);
  assert.equal(hits[1].targetId, enemy.id);
  assert.equal(session.kills, 1);
});

test('each shotgun pellet can hit a teammate, with half damage per pellet', t => {
  const { mate, fire, hits, session } = arena(t, new Shotgun());
  const enemy = session.spawnEnemy('walker', { x: 0, z: -5 });
  fire();
  assert.equal(mate.damageable.health, 32.5);
  assert.equal(enemy.damageable.health, 68);
  assert.equal(hits[0].targetId, mate.id);
});

test('a sniper pierces enemies up to a teammate and stops at the teammate', t => {
  const { mate, fire, hits, session } = arena(t, new Sniper(), { z: -8 });
  const front = session.spawnEnemy('walker', { x: 0, z: -5 });
  const behind = session.spawnEnemy('walker', { x: 0, z: -11 });
  fire();
  assert.deepEqual(hits[0].hits.map(hit => hit.targetId), [front.id, mate.id]);
  assert.equal(front.damageable.health, 0);
  assert.equal(mate.damageable.health, 25);
  assert.equal(behind.damageable.health, 68);
  assert.equal(session.kills, 1);
});

test('a single-target melee attack chooses the closer teammate', t => {
  const { mate, fire, hits, session } = arena(t, new Chainsaw(), { z: -1.5 });
  const enemy = session.spawnEnemy('walker', { x: 0, z: -2.5 });
  fire();
  assert.equal(mate.damageable.health, 90);
  assert.equal(enemy.damageable.health, 68);
  assert.equal(hits[0].targetId, mate.id);
});

test('a charged bat checks the current pose and sweeps living teammates with the same arc and walls', t => {
  const { ctx, player, mate, fire, hits, session } = arena(t, new Bat(), { x: 1, z: -1 });
  const offArc = new CombatPlayer('off-arc', { x: 1, z: 0 }, ctx.events);
  const behindWall = new CombatPlayer('shielded', { x: 0, z: -2 }, ctx.events);
  ctx.players.push(offArc, behindWall);
  ctx.collision.add(new Aabb(-0.15, 0, -1.4, 0.15, 2, -1.2));
  const enemy = session.spawnEnemy('walker', { x: -1, z: -1.5 });
  fire();
  assert.equal(mate.damageable.health, 100);
  ctx.time += 0.7;
  // Other seats can overwrite the aim during the wind-up.
  ctx.aim.direction.z = 1;
  player.update(0, ctx);
  assert.equal(mate.damageable.health, 45);
  assert.equal(offArc.damageable.health, 100);
  assert.equal(behindWall.damageable.health, 100);
  assert.equal(enemy.damageable.health, 0);
  assert.equal(session.kills, 1);
  assert.equal(hits[0].targetId, mate.id);
});
