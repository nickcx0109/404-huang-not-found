import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Enemy } from '../web/js/enemies/Enemy.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Runner } from '../web/js/enemies/Runner.js';
import { Boss } from '../web/js/enemies/boss/Boss.js';
import { BossBrain } from '../web/js/enemies/boss/BossBrain.js';
import { BOSS_RULES } from '../web/js/enemies/boss/BossRules.js';

const DT = 1 / 30;

function fixture({ prepare = null } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision, { clearance: 0.002 }), events: new EventBus() });
  const factory = new EnemyFactory(ctx, () => null, { prepare }).register('boss', Boss).register('walker', Walker).register('runner', Runner);
  const events = { damage: [], phases: [] };
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => events.damage.push(info));
  ctx.events.on(EVENTS.BOSS_PHASE_CHANGED, detail => events.phases.push({ ...detail }));
  return { ctx, factory, events };
}

function addPlayer(ctx, id, x, z) {
  const player = { id, position: { x, y: 0, z }, body: { radius: 0.35 }, downed: false, damageable: { alive: true } };
  ctx.players.push(player);
  return player;
}

function step(boss, ctx, seconds = DT) {
  for (let t = 0; t < seconds - 1e-9; t += DT) {
    ctx.time += DT;
    boss.update(DT, ctx);
  }
}

/** Lets the time of the boss's entrance pass without anything happening (the clock only). */
function enter(boss, ctx) {
  ctx.time = Math.max(ctx.time, boss.brain.restUntil);
}

function hurt(boss, amount) {
  boss.damageable.takeDamage(new DamageInfo({ amount, targetId: boss.id }));
}

test('a boss is an Enemy with a BossBrain, one-player health and heavy, slow stats', () => {
  const { factory } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 });
  assert.ok(boss instanceof Enemy);
  assert.ok(boss.brain instanceof BossBrain);
  assert.equal(boss.type, 'boss');
  assert.equal(boss.phase, 1);
  assert.equal(boss.maxHealth, 6600, 'one player until muster');
  assert.equal(boss.damageable.health, 6600);
  assert.equal(boss.speed, BOSS_RULES.speed);
  assert.equal(boss.pushScale, BOSS_RULES.pushScale);
  assert.equal(boss.stunScale, BOSS_RULES.stunScale);
  assert.equal(boss.telegraph, null);
  assert.equal(new Boss({ events: new EventBus(), pathFinder: factory.ctx.pathFinder }, { health: 2000 }).maxHealth, 500);
  assert.throws(() => new Boss({ events: new EventBus(), pathFinder: factory.ctx.pathFinder }, { health: 0 }), RangeError);
});

test('the boss keeps the walking column of a zombie but has an 8 times bigger body to shoot', () => {
  const { factory } = fixture();
  const walker = factory.create('walker', { x: 0, z: 0 });
  const boss = factory.create('boss', { x: 0, z: 0 });
  const scale = BOSS_RULES.scale;
  assert.equal(scale, 8);
  assert.equal(boss.radius, walker.radius);
  assert.equal(boss.height, walker.height);
  assert.ok(Math.abs(boss.hitVolume.maxX - boss.hitVolume.minX - 2 * walker.radius * scale) < 1e-9);
  assert.ok(Math.abs(boss.hitVolume.maxY - walker.height * scale) < 1e-9);
  assert.ok(Math.abs(boss.headHeight - (walker.height * scale - 0.4 * scale)) < 1e-9);
  assert.ok(boss.hitVolume.maxY > 14, 'about 14 m tall');
  assert.ok(boss.headHeight < boss.hitVolume.maxY && boss.headHeight > walker.height);
  // a shot over a walker's head (3 m up) and one beside it both hit the giant
  const high = { x: -10, y: 3, z: 0 };
  const beside = { x: -10, y: 1, z: 0.6 };
  const east = { x: 1, y: 0, z: 0 };
  assert.equal(walker.hitVolume.rayDistance(high, east, 50), Infinity);
  assert.ok(boss.hitVolume.rayDistance(high, east, 50) < 50);
  assert.equal(walker.hitVolume.rayDistance(beside, east, 50), Infinity);
  assert.ok(boss.hitVolume.rayDistance(beside, east, 50) < 50);
  // it follows the boss when it moves
  boss.position.x = 5;
  boss.syncView();
  assert.ok(Math.abs((boss.hitVolume.minX + boss.hitVolume.maxX) / 2 - 5) < 1e-9);
});

test('muster sets maximum and current health for the team size', () => {
  const { factory } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 });
  assert.equal(boss.muster(2), boss);
  assert.deepEqual([boss.maxHealth, boss.damageable.health, boss.damageable.maxHealth], [13200, 13200, 13200]);
  boss.muster(3);
  assert.deepEqual([boss.maxHealth, boss.damageable.health], [26400, 26400]);
  boss.muster(4);
  assert.deepEqual([boss.maxHealth, boss.damageable.health], [26400, 26400]);
  boss.muster(1);
  assert.deepEqual([boss.maxHealth, boss.damageable.health], [6600, 6600]);
  assert.throws(() => boss.muster(0), RangeError);
});

test('phase 2 starts at half health of the mustered maximum, once: faster walking and shorter cooldowns', () => {
  const { ctx, factory, events } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 }).muster(2);
  assert.equal(boss.cooldownScale, 1);
  hurt(boss, 13200 / 2 - 1);
  step(boss, ctx);
  assert.equal(boss.phase, 1);
  assert.deepEqual(events.phases, []);
  hurt(boss, 1);
  step(boss, ctx);
  assert.equal(boss.phase, 2);
  assert.deepEqual(events.phases, [{ id: boss.id, phase: 2 }]);
  assert.equal(boss.speed, BOSS_RULES.phaseTwoSpeed);
  assert.equal(boss.cooldownScale, 0.65);
  hurt(boss, 500);
  step(boss, ctx, 0.5);
  assert.equal(events.phases.length, 1, 'only once');
});

test('a killing blow from phase 1 does not announce phase 2', () => {
  const { ctx, factory, events } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 });
  hurt(boss, 6600);
  step(boss, ctx);
  assert.deepEqual(events.phases, []);
});

test('Difficulty.tune composes: both phase speeds and every move get the same factor, health stays', () => {
  const difficulty = new Difficulty({ speed: 1.5, damage: 2 });
  const { ctx, factory, events } = fixture({ prepare: enemy => difficulty.tune(enemy) });
  const boss = factory.create('boss', { x: 0, z: 0 });
  enter(boss, ctx);
  assert.ok(Math.abs(boss.speed - BOSS_RULES.speed * 1.5) < 1e-9);
  assert.equal(boss.damageScale, 2);
  assert.equal(boss.maxHealth, 6600);
  hurt(boss, 3300);
  step(boss, ctx);
  assert.ok(Math.abs(boss.speed - BOSS_RULES.phaseTwoSpeed * 1.5) < 1e-9);
  addPlayer(ctx, 'p', 3.5, 0);
  step(boss, ctx, BOSS_RULES.slamWindup + 0.3);
  assert.ok(events.damage.some(info => info.targetId === 'p' && info.amount === BOSS_RULES.slamDamage * 2), 'a doubled slam');
});

test('the boss walks to a far player, and telegraphs a slam on a near one before it lands', () => {
  const { ctx, factory, events } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 });
  enter(boss, ctx);
  // Between slam and charge range: it walks.
  const player = addPlayer(ctx, 'p', 0, BOSS_RULES.slamTrigger + 1.5);
  step(boss, ctx, 0.3);
  assert.ok(boss.position.z > 0.5, 'walked toward the player');
  assert.equal(boss.chaseTarget, player);
  // now close: a slam starts and shows its ring
  player.position.z = boss.position.z + 3.5;
  step(boss, ctx);
  const warning = boss.telegraph;
  assert.ok(warning);
  assert.deepEqual(Object.keys(warning).sort(), ['kind', 'progress', 'radius', 'toX', 'toZ', 'x', 'z']);
  assert.equal(warning.kind, 'slam');
  assert.equal(warning.radius, BOSS_RULES.slamRadius);
  assert.ok(Math.abs(warning.x - boss.position.x) < 1e-9 && Math.abs(warning.z - boss.position.z) < 1e-9);
  const standsAt = { ...boss.position };
  const before = warning.progress;
  step(boss, ctx, 0.5);
  assert.ok(boss.telegraph.progress > before);
  assert.deepEqual(boss.position, standsAt, 'stands still while winding up');
  assert.equal(events.damage.length, 0);
  step(boss, ctx, BOSS_RULES.slamWindup - 0.5 + 0.1);
  assert.equal(boss.telegraph, null);
  assert.deepEqual(events.damage.map(info => [info.sourceId, info.targetId, info.amount]), [[boss.id, 'p', BOSS_RULES.slamDamage]]);
});

test('the boss charges a player far across the roof', () => {
  const { ctx, factory, events } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 });
  enter(boss, ctx);
  const player = addPlayer(ctx, 'p', 12, 0);
  step(boss, ctx);
  assert.equal(boss.telegraph?.kind, 'charge');
  assert.ok(Math.abs(boss.telegraph.toX - (12 + BOSS_RULES.chargeOvershoot)) < 0.2);
  assert.equal(boss.telegraph.radius, boss.hitRadius, 'a lane as wide as its body');
  step(boss, ctx, BOSS_RULES.chargeWindup + 1.5);
  assert.ok(boss.position.x > 11, 'dashed across');
  assert.ok(events.damage.some(info => info.targetId === player.id && info.amount === BOSS_RULES.chargeDamage));
});

test('a pooled boss comes back with everything reset', () => {
  const { ctx, factory } = fixture();
  const boss = factory.create('boss', { x: 0, z: 0 }).muster(3);
  enter(boss, ctx);
  const oldId = boss.id;
  hurt(boss, 15000);
  step(boss, ctx);
  addPlayer(ctx, 'p', boss.position.x + 1.5, boss.position.z);
  step(boss, ctx);
  assert.equal(boss.phase, 2);
  assert.ok(boss.telegraph, 'mid wind-up');
  factory.release(boss);
  assert.equal(boss.telegraph, null);
  const again = factory.create('boss', { x: 4, z: -4 });
  assert.equal(again, boss);
  assert.notEqual(again.id, oldId);
  assert.equal(again.phase, 1);
  assert.equal(again.speed, BOSS_RULES.speed);
  assert.equal(again.cooldownScale, 1);
  assert.deepEqual([again.maxHealth, again.damageable.health], [6600, 6600]);
  assert.equal(again.brain.current, null);
  assert.equal(again.brain.restUntil, ctx.time + BOSS_RULES.entrance, 'a fresh entrance on every reuse');
  assert.equal(again.chaseTarget, null);
  assert.equal(again.telegraph, null);
  for (const move of again.moves) assert.deepEqual([move.busy, move.readyAt, move.target], [false, -Infinity, null]);
  assert.deepEqual(again.position, { x: 4, y: 0, z: -4 });
  assert.ok(Math.abs((again.hitVolume.minX + again.hitVolume.maxX) / 2 - 4) < 1e-9);
});

test('the boss has an entrance: for `entrance` seconds after it appears it neither walks nor starts a move', () => {
  const { ctx, factory, events } = fixture();
  ctx.time = 10;
  const boss = factory.create('boss', { x: 0, z: 0 }).muster(2);
  assert.equal(BOSS_RULES.entrance, 2.5);
  assert.equal(boss.brain.restUntil, 10 + BOSS_RULES.entrance, 'muster neither shortens nor restarts it');
  const near = addPlayer(ctx, 'near', 1.5, 0);
  addPlayer(ctx, 'far', 0, 10);
  step(boss, ctx, BOSS_RULES.entrance - 0.1);
  boss.muster(3);
  assert.equal(boss.brain.restUntil, 10 + BOSS_RULES.entrance);
  assert.deepEqual(boss.position, { x: 0, y: 0, z: 0 }, 'it did not walk');
  assert.equal(boss.telegraph, null, 'no warning during the entrance');
  assert.equal(boss.brain.current, null);
  assert.equal(boss.chaseTarget, near, 'it already faces the nearest player');
  assert.equal(events.damage.length, 0);
  step(boss, ctx, 0.2);
  assert.ok(boss.telegraph, 'a move starts right after the entrance');
});

test('soon after its entrance the boss roars and summons a horde, asked of whoever answers ENEMY_SPAWN_REQUESTED', () => {
  const { ctx, factory } = fixture();
  ctx.level = { spawns: { zombies: [{ x: -20, z: -20, r: 2 }, { x: 20, z: -20, r: 2 }] } };
  ctx.events.on(EVENTS.ENEMY_SPAWN_REQUESTED, request => {
    request.enemy = factory.create(request.type, request);
    ctx.enemies.push(request.enemy);
  });
  // Almost rooted, so the player stays beyond charge range and only the summon can start.
  const boss = new Boss({ events: ctx.events, pathFinder: ctx.pathFinder, view: null }, { speed: 0.01, phaseTwoSpeed: 0.02 });
  boss.activate('enemy-boss', { x: 0, z: 0 }, ctx);
  ctx.enemies.push(boss);
  enter(boss, ctx);
  addPlayer(ctx, 'p', 0, BOSS_RULES.chargeMaxRange + 3);
  step(boss, ctx, BOSS_RULES.summonOpening - 0.2);
  assert.equal(ctx.enemies.length, 1, 'nothing before the opening');
  let roared = false;
  for (let t = 0; t < 1.5 && !roared; t += DT) {
    step(boss, ctx);
    roared = boss.telegraph?.kind === 'summon';
  }
  assert.ok(roared, 'it roars');
  assert.equal(boss.telegraph.radius, BOSS_RULES.summonRadius);
  assert.deepEqual([boss.telegraph.toX, boss.telegraph.toZ], [boss.telegraph.x, boss.telegraph.z]);
  step(boss, ctx, BOSS_RULES.summonWindup + 0.1);
  const small = ctx.enemies.filter(enemy => enemy !== boss);
  assert.equal(small.length, BOSS_RULES.summonCount);
  assert.ok(small.some(enemy => enemy.type === 'runner') && small.some(enemy => enemy.type === 'walker'));
});

test('entrance 0 acts at once, as before', () => {
  const { ctx } = fixture();
  const boss = new Boss({ events: ctx.events, pathFinder: ctx.pathFinder, view: null }, { entrance: 0 });
  boss.activate('enemy-1', { x: 0, z: 0 }, ctx);
  addPlayer(ctx, 'p', 10, 0);
  step(boss, ctx);
  assert.equal(boss.telegraph?.kind, 'charge');
});
