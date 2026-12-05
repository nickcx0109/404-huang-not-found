import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { ExampleWaveDirector } from '../web/js/game/WaveDirector.js';
import { EVENTS } from '../web/js/game/events.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Runner } from '../web/js/enemies/Runner.js';
import { Tank } from '../web/js/enemies/Tank.js';
import { Exploder } from '../web/js/enemies/Exploder.js';
import { EXPLODER_SETTINGS } from '../web/js/enemies/exploderSettings.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { PLAYER_SPEED } from '../web/js/player/PlayerSpeed.js';

function addPlayer(ctx, id, x, z, y = 0) {
  const player = new CombatPlayer(id, { x, y, z }, ctx.events);
  ctx.players.push(player);
  return player;
}

function fixture(type, options = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const ctx = new GameContext({ collision, events: new EventBus(), rng: () => 0.5,
    pathFinder: new PathFinder(collision, { clearance: 0.002 }),
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 0 }] }, markers: [] } });
  const player = addPlayer(ctx, 'player', 0, 0);
  const factory = new EnemyFactory(ctx).register('walker', Walker).register('runner', Runner)
    .register('tank', Tank).register('exploder', Exploder);
  const director = new ExampleWaveDirector({ type, initialCount: 1, maxCount: 1 });
  const session = new GameSession(ctx, { factory, director, breakSeconds: 0, ...options });
  session.start();
  session.update(0.05);
  return { ctx, player, factory, session, enemy: ctx.enemies[0] };
}

function place(enemy, x, z) {
  enemy.position.x = x;
  enemy.position.z = z;
  enemy.syncView();
}

test('Runner and Tank have distinct speed, health and attack profiles relative to Walker', () => {
  const { ctx, factory, session } = fixture('walker');
  const walker = ctx.enemies[0];
  const runner = factory.create('runner', { x: 3, z: 3 });
  const tank = factory.create('tank', { x: 4, z: 4 });
  assert.ok(runner.speed > walker.speed);
  assert.ok(runner.damageable.maxHealth < walker.damageable.maxHealth);
  assert.ok(tank.speed < walker.speed);
  assert.ok(tank.damageable.maxHealth > walker.damageable.maxHealth);
  assert.ok(tank.attackDamage > walker.attackDamage);
  session.dispose();
});

test('a walking player is slowly caught, a sprinting one gets away, and a tank never keeps up', () => {
  const { factory, session } = fixture('walker');
  const speed = type => factory.create(type, { x: 3, z: 3 }).speed;
  for (const type of ['walker', 'runner', 'exploder']) {
    assert.ok(speed(type) > PLAYER_SPEED.walk, type + ' catches a walking player');
    assert.ok(speed(type) <= PLAYER_SPEED.walk + 1, type + ' only a little faster than walking');
    assert.ok(speed(type) < PLAYER_SPEED.sprint - 1, type + ' is left behind by sprinting');
  }
  assert.ok(speed('runner') > speed('walker'));
  assert.ok(speed('tank') < PLAYER_SPEED.walk * 0.6);
  session.dispose();
});

for (const type of ['runner', 'tank', 'exploder']) {
  test(`${type} recycles on death and respawns with fresh identity, health and navigation state`, () => {
    const { ctx, player, session, enemy } = fixture(type);
    const oldId = enemy.id;
    const position = enemy.position;
    const route = enemy.route;
    const hitVolume = enemy.hitVolume;
    enemy.nextAttackAt = 100;
    enemy.nextPathAt = 100;
    enemy.route.length = 2;
    enemy.routeIndex = 1;
    ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
      amount: 1000, sourceId: player.id, targetId: oldId,
    }));
    assert.equal(session.kills, 1);
    assert.equal(enemy.deathRecorded, true);
    assert.equal(player.damageable.health, 100);
    session.update(0.05);
    assert.equal(enemy.active, false);
    assert.equal(ctx.pools.get('enemy:' + type).activeCount, 0);
    session.update(0.05);
    const reused = ctx.enemies[0];
    assert.equal(reused, enemy);
    assert.notEqual(reused.id, oldId);
    assert.equal(reused.position, position);
    assert.equal(reused.route, route);
    assert.equal(reused.hitVolume, hitVolume);
    assert.equal(reused.damageable.health, reused.damageable.maxHealth);
    assert.equal(reused.active, true);
    assert.equal(reused.deathRecorded, false);
    assert.equal(reused.route.length, 0);
    assert.equal(reused.routeIndex, 0);
    assert.equal(reused.nextAttackAt, ctx.time);
    assert.equal(reused.nextPathAt, ctx.time);
    assert.deepEqual(reused.position, { x: 5, y: 0, z: 5 });
    assert.equal(ctx.pools.get('enemy:' + type).activeCount, 1);
    assert.equal(session.resolveDamage(new DamageInfo({ amount: 1000,
      sourceId: player.id, targetId: oldId })), 0);
    session.dispose();
    assert.equal(enemy.disposed, true);
    assert.equal(ctx.pools.size, 0);
  });

  test(`${type} follows buffered paths around cover and cannot attack through a wall`, () => {
    const { ctx, player, enemy, session } = fixture(type);
    place(enemy, -3, 0);
    ctx.collision.add(new Aabb(-1.6, 0, -0.7, -1.4, 3, 0.7));
    for (let frame = 0; frame < 400; frame++) {
      ctx.time += 0.05;
      enemy.moveToward(player, 0.05, ctx);
    }
    assert.ok(Math.hypot(enemy.position.x, enemy.position.z) < 0.2);
    place(enemy, -0.8, 0);
    assert.equal(enemy.canAttack(player, ctx), true);
    ctx.collision.add(new Aabb(-0.5, 0, -1, -0.4, 3, 1));
    enemy.update(0.05, ctx);
    assert.equal(enemy.canAttack(player, ctx), false);
    assert.equal(player.damageable.health, 100);
    assert.equal(enemy.damageable.alive, true);
    session.dispose();
  });
}

for (const [type, damage] of [['runner', 6], ['tank', 18]]) {
  test(`${type} attacks via Session damage, respects cooldown, and attacks immediately after respawn`, () => {
    const { ctx, player, enemy, session } = fixture(type);
    place(enemy, -0.8, 0);
    enemy.update(0.05, ctx);
    assert.equal(player.damageable.health, 100 - damage);
    enemy.update(0.05, ctx);
    assert.equal(player.damageable.health, 100 - damage);
    ctx.time += 1;
    enemy.update(0.05, ctx);
    assert.equal(player.damageable.health, 100 - damage * 2);
    ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
      amount: 1000, sourceId: player.id, targetId: enemy.id,
    }));
    session.update(0.05);
    session.update(0.05);
    place(enemy, -0.8, 0);
    enemy.update(0.05, ctx);
    assert.equal(player.damageable.health, 100 - damage * 3);
    session.dispose();
  });
}

/** Steps the session `seconds` forward, in the fixture's 0.05 s steps. */
function run(session, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) session.update(0.05);
}

function watch(ctx) {
  const seen = { lit: [], booms: [], requests: [], deaths: [] };
  ctx.events.on(EVENTS.ENEMY_FUSE_LIT, detail => seen.lit.push(detail));
  ctx.events.on(EVENTS.EXPLODED, detail => seen.booms.push(detail));
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => seen.requests.push(info));
  ctx.events.on(EVENTS.ENTITY_DIED, detail => seen.deaths.push(detail.entity.id));
  return seen;
}

test('Exploder contact lights a fuse that hurts no one; after it burns down the blast hits players and zombies', () => {
  const { ctx, player, enemy, factory, session } = fixture('exploder');
  place(enemy, -0.8, 0);
  const nearby = addPlayer(ctx, 'nearby', -0.8, 2.5);
  const outside = addPlayer(ctx, 'outside', -0.8, enemy.blastRadius + nearby.body.radius + 0.01);
  const above = addPlayer(ctx, 'above', -0.8, 1, 5);
  const covered = addPlayer(ctx, 'covered', -2.8, 0);
  const tank = factory.create('tank', { x: -0.8, z: -1.5 });
  tank.speed = 0; // stands where the blast will reach it, out of claw reach of the player
  const far = factory.create('walker', { x: 8, z: 8 });
  ctx.enemies.push(tank, far);
  ctx.collision.add(new Aabb(-2, 0, -0.5, -1.9, 3, 0.5));
  const seen = watch(ctx);

  session.update(0.05);
  assert.equal(enemy.fusing, true);
  assert.equal(seen.lit.length, 1);
  assert.deepEqual([seen.lit[0].x, seen.lit[0].z], [-0.8, 0]);
  assert.equal(seen.requests.filter(info => info.sourceId === enemy.id).length, 0, 'contact alone hurts no one');
  run(session, EXPLODER_SETTINGS.fuseSeconds - 0.15);
  assert.equal(enemy.fusing, true);
  assert.deepEqual([enemy.position.x, enemy.position.z], [-0.8, 0], 'a lit exploder stops where it is');
  assert.equal(player.damageable.health, 100);
  assert.equal(seen.booms.length, 0);

  run(session, 0.15);
  assert.equal(enemy.detonated, true);
  assert.equal(enemy.damageable.alive, false);
  assert.equal(player.damageable.health, 60);
  assert.equal(nearby.damageable.health, 60);
  for (const safe of [outside, above, covered]) assert.equal(safe.damageable.health, 100);
  assert.equal(tank.damageable.health, tank.damageable.maxHealth - 40, 'other zombies in the blast are hurt too');
  assert.equal(far.damageable.health, far.damageable.maxHealth);
  assert.equal(seen.booms.length, 1);
  assert.equal(seen.booms[0].kind, 'exploder');
  assert.equal(seen.booms[0].radius, enemy.blastRadius);
  const blast = seen.requests.filter(info => info.sourceId === enemy.id);
  assert.ok(blast.every(info => info instanceof DamageInfo && info.kind === 'explosion'));
  assert.deepEqual(seen.deaths, [enemy.id]);
  assert.equal(session.kills, 0, 'blowing itself up is not a kill');
  session.update(0.05);
  assert.equal(seen.booms.length, 1, 'it goes off once');
  session.dispose();
});

test('killing a lit Exploder sets it off at once and counts the kill; killing an unlit one does not blow it up', () => {
  const { ctx, player, enemy, session } = fixture('exploder');
  place(enemy, -0.8, 0);
  const seen = watch(ctx);
  session.update(0.05);
  assert.equal(enemy.fusing, true);
  ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({ amount: 100, sourceId: player.id, targetId: enemy.id }));
  assert.equal(enemy.fusing, false);
  assert.equal(enemy.detonated, true);
  assert.equal(seen.booms.length, 1, 'the fuse is cut short, not put out');
  assert.equal(player.damageable.health, 60);
  assert.equal(session.kills, 1);
  run(session, 1);
  assert.equal(seen.booms.length, 1);
  session.dispose();

  const second = fixture('exploder');
  place(second.enemy, -6, 0);
  const quiet = watch(second.ctx);
  second.ctx.events.emit(EVENTS.DAMAGE_REQUESTED,
    new DamageInfo({ amount: 100, sourceId: second.player.id, targetId: second.enemy.id }));
  assert.equal(second.enemy.damageable.alive, false);
  run(second.session, 1);
  assert.equal(quiet.booms.length, 0);
  assert.equal(quiet.lit.length, 0);
  assert.equal(second.player.damageable.health, 100);
  second.session.dispose();
});

test('one blast that kills another lit Exploder sets that one off too', () => {
  const { ctx, player, enemy, factory, session } = fixture('exploder');
  place(enemy, -0.8, 0);
  const other = factory.create('exploder', { x: 0.8, z: 0 });
  ctx.enemies.push(other);
  const seen = watch(ctx);
  session.update(0.05);
  assert.equal(other.fusing, true);
  other.damageable.health = 30;
  enemy.fuse.endsAt = ctx.time;
  session.update(0.05);
  assert.equal(seen.booms.length, 2);
  assert.equal(other.detonated, true);
  assert.equal(player.damageable.health, 20);
  session.dispose();
});

test('Exploder waits for unobstructed contact at its own height and resets its fuse on pooled respawn', () => {
  const { ctx, player, enemy, session } = fixture('exploder');
  const roof = addPlayer(ctx, 'roof', -0.8, 1, 3);
  place(enemy, -0.8, 1);
  enemy.attack(roof, ctx);
  assert.equal(enemy.fusing, false, 'a player right above is out of reach');
  place(enemy, -2, 0);
  enemy.attack(player, ctx);
  assert.equal(enemy.fusing, false, 'too far away');
  place(enemy, -0.8, 0);
  session.update(0.05);
  assert.equal(enemy.fusing, true);
  run(session, EXPLODER_SETTINGS.fuseSeconds);
  assert.equal(player.damageable.health, 60);
  const oldId = enemy.id;
  run(session, 0.1);
  assert.equal(ctx.enemies[0], enemy, 'the pool hands the same object back');
  assert.notEqual(enemy.id, oldId);
  assert.equal(enemy.fusing, false);
  assert.equal(enemy.detonated, false);
  assert.equal(enemy.damageable.health, 50);
  ctx.events.emit(EVENTS.ENTITY_DIED, { entity: enemy, info: null });
  assert.equal(enemy.detonated, false, 'the old death watch was removed');
  place(enemy, -0.8, 0);
  run(session, EXPLODER_SETTINGS.fuseSeconds + 0.1);
  assert.equal(player.damageable.health, 20);
  assert.equal(enemy.damageable.alive, false);
  session.dispose();
});

test('A lethal Exploder blast enters GameOver through Session and cleans up on disposal', () => {
  const { ctx, player, enemy, session } = fixture('exploder');
  player.damageable.health = 40;
  place(enemy, -0.8, 0);
  let gameOvers = 0;
  ctx.events.on(EVENTS.GAME_OVER, () => gameOvers++);
  run(session, EXPLODER_SETTINGS.fuseSeconds + 0.1);
  assert.equal(player.damageable.alive, false);
  assert.equal(enemy.damageable.alive, false);
  assert.equal(session.state, 'game-over');
  session.update(0.05);
  assert.equal(gameOvers, 1);
  assert.equal(enemy.active, true);
  session.dispose();
  assert.equal(enemy.active, false);
  assert.equal(enemy.disposed, true);
});

test('Exploder blast passes through the damage pipeline; plain enemy-on-enemy damage is still refused', () => {
  const applied = [];
  const damagePipeline = { apply(info) {
    applied.push(info);
    return info.targetId === info.sourceId ? info : info.withAmount(info.amount / 2);
  } };
  const { ctx, player, enemy, factory, session } = fixture('exploder', { damagePipeline });
  const other = factory.create('tank', { x: -1, z: 1.6 });
  other.speed = 0;
  ctx.enemies.push(other);
  place(enemy, -0.8, 0);
  assert.equal(session.resolveDamage(new DamageInfo({ amount: 100, sourceId: enemy.id, targetId: other.id })), 0);
  run(session, EXPLODER_SETTINGS.fuseSeconds + 0.1);
  assert.equal(player.damageable.health, 80);
  assert.equal(other.damageable.health, other.damageable.maxHealth - 20);
  assert.equal(enemy.damageable.alive, false);
  assert.deepEqual(applied.map(info => info.targetId), [other.id, player.id, enemy.id]);
  session.dispose();
});
