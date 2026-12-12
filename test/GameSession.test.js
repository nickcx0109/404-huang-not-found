import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { damageInRadius } from '../web/js/effects/AreaDamage.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { ExampleWaveDirector, WaveDirector } from '../web/js/game/WaveDirector.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { Pistol } from '../web/js/weapons/Pistol.js';
import { EVENTS } from '../web/js/game/events.js';

function fixture() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const events = new EventBus();
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events, rng: () => 0.5,
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 1 }] }, markers: [] } });
  const player = new CombatPlayer('player', { x: 0, z: 0 }, events);
  player.weapons.add(new Pistol());
  ctx.players.push(player);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const director = new ExampleWaveDirector({ type: 'walker', initialCount: 1, maxCount: 2 });
  const session = new GameSession(ctx, { factory, director, breakSeconds: 0.1 });
  return { ctx, player, session };
}

test('GameSession transitions Lobby -> Playing -> WaveBreak -> Playing and records a death once', () => {
  const { ctx, player, session } = fixture();
  assert.equal(session.state, 'lobby');
  session.update(0.05);
  assert.equal(session.wave, 0);
  session.start();
  session.update(0.05);
  assert.equal(session.state, 'playing');
  assert.equal(ctx.enemies.length, 1);
  const enemy = ctx.enemies[0];
  const oldId = enemy.id;
  const info = new DamageInfo({ amount: 34, targetId: enemy.id, sourceId: player.id, hitPart: 'head' });
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, info);
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, info);
  ctx.events.emit(EVENTS.ENTITY_DIED, { entity: enemy, info });
  assert.equal(enemy.deathRecorded, true);
  assert.equal(session.kills, 1);
  session.update(0.05);
  assert.equal(session.state, 'wave-break');
  assert.equal(ctx.enemies.length, 0);
  session.update(0.05);
  session.update(0.05);
  assert.equal(session.state, 'playing');
  assert.equal(session.wave, 2);
  assert.equal(ctx.enemies.length, 2);
  assert.notEqual(ctx.enemies[0].id, oldId);
  assert.equal(session.resolveDamage(info), 0);
  session.dispose();
  assert.equal(ctx.pools.size, 0);
});

test('GameSession owns game over, rejects direct self-hits and unknown damage and disables commands after death', () => {
  const { ctx, player, session } = fixture();
  let gameOvers = 0;
  ctx.events.on(EVENTS.GAME_OVER, () => gameOvers++);
  session.start();
  session.update(0.05);
  const enemy = ctx.enemies[0];
  for (const sourceId of ['unknown', player.id]) {
    ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 100, sourceId, targetId: player.id }));
  }
  assert.equal(player.damageable.health, 100);
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 100, sourceId: enemy.id, targetId: player.id, kind: 'melee' }));
  session.update(0.05);
  assert.equal(session.state, 'game-over');
  assert.equal(session.canMove, false);
  ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: player.id });
  assert.equal(player.weapons.current.ammo, 12);
  session.update(0.05);
  assert.equal(gameOvers, 1);
  assert.throws(() => session.update(-1));
  assert.throws(() => session.update(1));
  session.dispose();
  session.dispose();
  session.start();
  session.update(0.05);
  assert.equal(session.state, null);
});

test('WaveDirector defines an extension contract and empty spawn areas fail explicitly', () => {
  assert.throws(() => new WaveDirector().start());
  assert.throws(() => new WaveDirector().nextSpawn());
  const { ctx } = fixture();
  ctx.level.spawns.zombies.length = 0;
  assert.throws(() => new ExampleWaveDirector().start(1, ctx), /spawn areas/);
});

test('Area damage deals half to a teammate and full damage to its owner and enemies', () => {
  const { ctx, player, session } = fixture();
  const mate = new CombatPlayer('mate', { x: 1, z: 0 }, ctx.events);
  ctx.players.push(mate);
  session.start();
  session.update(0.05);
  const enemy = ctx.enemies[0];
  const previousHealth = enemy.damageable.health;
  const count = damageInRadius(ctx, { centre: player.position, radius: 20, sourceId: player.id,
    kind: 'explosion', damageAt: () => 30 });
  assert.equal(count, 3);
  assert.equal(enemy.damageable.health, previousHealth - 30);
  assert.equal(mate.damageable.health, 85);
  assert.equal(player.damageable.health, 70);
  session.dispose();
});

test('Friendly fire uses body damage, can down once, and awards no kills', () => {
  const { ctx, player, session } = fixture();
  const mate = new CombatPlayer('mate', { x: 1, z: 0 }, ctx.events);
  ctx.players.push(mate);
  session.start();
  session.update(0.05);
  const damaged = [];
  const downs = [];
  ctx.events.on(EVENTS.ENTITY_DAMAGED, detail => damaged.push(detail));
  ctx.events.on(EVENTS.PLAYER_DOWNED, detail => downs.push(detail.ownerId));
  const hit = new DamageInfo({ amount: 120, sourceId: player.id, targetId: mate.id, hitPart: 'head' });
  assert.equal(session.resolveDamage(hit), 60);
  assert.equal(session.resolveDamage(new DamageInfo({ ...hit, fixed: true })), 40);
  assert.equal(session.resolveDamage(hit), 0);
  assert.deepEqual(damaged.map(({ amount, info }) => [amount, info.hitPart, info.sourceId]),
    [[60, 'body', player.id], [40, 'body', player.id]]);
  assert.deepEqual(downs, [mate.id]);
  assert.equal(mate.downed, true);
  assert.equal(session.kills, 0);
  assert.equal(session.results.find(row => row.id === player.id).kills, 0);
  session.dispose();
});

test('going down cancels every reload of that player, in hand or holstered, and a revive does not restart them', () => {
  const { ctx, player, session } = fixture();
  ctx.players.push(new CombatPlayer('mate', { x: 1, z: 0 }, ctx.events)); // keeps the session alive while 'player' is down
  session.start();
  session.update(0);
  const pistol = player.weapons.current;
  const events = [];
  ctx.events.on(EVENTS.WEAPON_RELOADED, detail => events.push(detail));
  pistol.ammo = 6;
  const other = player.weapons.add(new Pistol());
  other.ammo = 5;
  other.reload(ctx);
  player.weapons.switchTo(0);
  ctx.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId: player.id });
  assert.deepEqual([pistol.reloading, other.reloading], [true, true]);
  player.damageable.takeDamage(new DamageInfo({ sourceId: 'z', targetId: player.id, amount: 100 }));
  assert.deepEqual([pistol.reloading, other.reloading], [false, false]);
  assert.deepEqual([pistol.ammo, pistol.reserve, other.ammo, other.reserve], [6, 60, 5, 60]);
  assert.equal(events.length, 2);
  assert.ok(events.every(detail => detail.interrupted === true && detail.cancelled === true));
  for (let index = 0; index < 100; index++) session.update(0.05);
  assert.deepEqual([pistol.ammo, pistol.reserve, other.ammo, other.reserve], [6, 60, 5, 60]);
  player.damageable.revive(40);
  assert.equal(pistol.reloading, false, 'a revive does not restart the reload');
  ctx.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId: player.id });
  assert.equal(pistol.reloading, true);
  for (let index = 0; index < 100; index++) session.update(0.05);
  assert.deepEqual([pistol.ammo, pistol.reserve], [12, 54]);
});
