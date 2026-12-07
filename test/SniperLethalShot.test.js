import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { DamagePipeline, HeadshotRule } from '../web/js/entities/DamagePipeline.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Runner } from '../web/js/enemies/Runner.js';
import { Tank } from '../web/js/enemies/Tank.js';
import { Exploder } from '../web/js/enemies/Exploder.js';
import { Pouncer } from '../web/js/enemies/Pouncer.js';
import { Boss } from '../web/js/enemies/boss/Boss.js';
import { BOSS_RULES } from '../web/js/enemies/boss/BossRules.js';
import { Sniper } from '../web/js/weapons/Sniper.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { PiercingHitscanFire } from '../web/js/weapons/PiercingHitscanFire.js';
import { ShotDamage, FlatShotDamage, LethalShotDamage } from '../web/js/weapons/ShotDamage.js';

/** Real zombies, and DAMAGE_REQUESTED resolved the way GameSession.resolveDamage does (pipeline, then takeDamage). */
function fixture() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -200, maxX: 200, minZ: -200, maxZ: 200 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision, { clearance: 0.002 }), events: new EventBus() });
  const factory = new EnemyFactory(ctx).register('walker', Walker).register('runner', Runner).register('tank', Tank)
    .register('exploder', Exploder).register('pouncer', Pouncer).register('boss', Boss);
  const pipeline = new DamagePipeline([new HeadshotRule()]);
  const requests = [];
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => {
    requests.push(info);
    const target = ctx.enemies.find(enemy => enemy.id === info.targetId);
    target.damageable.takeDamage(pipeline.apply(info));
  });
  const spawn = (type, z) => {
    const enemy = factory.create(type, { x: 0, z });
    ctx.enemies.push(enemy);
    return enemy;
  };
  const aim = y => { ctx.aim = { origin: { x: 0, y, z: 0 }, direction: { x: 0, y: 0, z: -1 } }; };
  aim(1);
  return { ctx, spawn, aim, requests };
}

function fire(weapon, ctx) {
  weapon.ownerId = 'p1';
  ctx.time += 10;
  assert.equal(weapon.fire(ctx), true);
}

test('ShotDamage is abstract; the fire mode only takes a ShotDamage', () => {
  assert.throws(() => new ShotDamage(), TypeError);
  assert.throws(() => new PiercingHitscanFire({ damage: { infoFor: () => null } }), TypeError);
  assert.ok(new PiercingHitscanFire().damage instanceof FlatShotDamage);
  assert.ok(new Sniper().fireMode.damage instanceof LethalShotDamage);
});

for (const type of ['walker', 'runner', 'tank', 'exploder', 'pouncer']) {
  test(`one sniper round kills a ${type} at full health`, () => {
    const { ctx, spawn } = fixture();
    const zombie = spawn(type, -20);
    fire(new Sniper(), ctx);
    assert.equal(zombie.damageable.alive, false);
  });
}

test('the round still pierces: a tank and a walker in a line both die, nearest first', () => {
  const { ctx, spawn, requests } = fixture();
  const tank = spawn('tank', -10);
  const walker = spawn('walker', -30);
  fire(new Sniper(), ctx);
  assert.deepEqual(requests.map(info => info.targetId), [tank.id, walker.id]);
  assert.equal(tank.damageable.alive, false);
  assert.equal(walker.damageable.alive, false);
});

for (const [players, aimY] of [[1, 1], [3, 1], [1, 13.5]]) {
  test(`a sniper round takes exactly 1% of the boss's maximum health (${players} player(s), ${aimY > 10 ? 'head' : 'body'})`, () => {
    const { ctx, spawn, aim, requests } = fixture();
    const boss = spawn('boss', -40).muster(players);
    aim(aimY);
    const max = boss.damageable.maxHealth;
    fire(new Sniper(), ctx);
    assert.equal(requests[0].hitPart, aimY > 10 ? 'head' : 'body');
    assert.equal(BOSS_RULES.lethalHitShare, 0.01);
    assert.equal(max - boss.damageable.health, max * 0.01);
    assert.equal(boss.damageable.alive, true);
  });
}

test('a zombie in front of the boss dies and the boss behind it still loses 1%', () => {
  const { ctx, spawn } = fixture();
  const boss = spawn('boss', -60);
  const walker = spawn('walker', -10);
  fire(new Sniper(), ctx);
  assert.equal(walker.damageable.alive, false);
  assert.equal(boss.damageable.health, boss.damageable.maxHealth * 0.99);
});

test('other guns are unchanged: a rifle deals its flat damage, doubled on the head', () => {
  const { ctx, spawn, requests } = fixture();
  const tank = spawn('tank', -10);
  const rifle = new Rifle();
  fire(rifle, ctx);
  assert.equal(requests[0].fixed, false);
  assert.equal(tank.damageable.maxHealth - tank.damageable.health, rifle.createShot(ctx).damage);
});

test('the pipeline leaves a fixed amount alone and still doubles an ordinary headshot', () => {
  const pipeline = new DamagePipeline([new HeadshotRule()]);
  const head = { amount: 100, targetId: 'z', hitPart: 'head' };
  assert.equal(pipeline.apply(new DamageInfo(head)).amount, 200);
  assert.equal(pipeline.apply(new DamageInfo({ ...head, fixed: true })).amount, 100);
  assert.equal(new DamageInfo({ ...head, fixed: true }).withAmount(5).fixed, true);
});
