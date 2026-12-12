import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Runner } from '../web/js/enemies/Runner.js';
import { Tank } from '../web/js/enemies/Tank.js';
import { HitReaction, HitReactions } from '../web/js/enemies/HitReaction.js';
import { HitReactionSystem } from '../web/js/enemies/HitReactionSystem.js';
import { Stagger } from '../web/js/enemies/Stagger.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { EVENTS } from '../web/js/game/events.js';

const dmg = (weaponId, amount, extra = {}) => new DamageInfo({ amount, sourceId: 'p1', targetId: 'x', weaponId, ...extra });

function world({ walls = [] } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
  for (const wall of walls) collision.add(wall);
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision, { clearance: 0.002 }), events: new EventBus() });
  const player = { id: 'p1', position: { x: 0, y: 0, z: 0 }, body: { radius: 0.35 }, damageable: { alive: true } };
  ctx.players.push(player);
  const factory = new EnemyFactory(ctx).register('walker', Walker).register('runner', Runner).register('tank', Tank);
  const system = new HitReactionSystem(ctx);
  return { ctx, player, factory, system };
}

/** Gives the zombie plenty of health (a katana kills a walker outright) and a brain that does nothing. */
function steady(enemy) {
  enemy.damageable.maxHealth = 1000;
  enemy.damageable.reset();
  enemy.brain = { update() {} };
  return enemy;
}

/** Deals the hit the way the session does: through the zombie's own Damageable, so ENTITY_DAMAGED fires. */
function strike(enemy, weaponId, amount, extra) {
  return enemy.damageable.takeDamage(new DamageInfo({ amount, sourceId: 'p1', targetId: enemy.id, weaponId, ...extra }));
}

/** Runs the zombie for `seconds` (zombies slide only while reeling; the brain is out of the way). */
function run(enemy, ctx, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 0.05) {
    ctx.time += 0.05;
    enemy.update(0.05, ctx);
  }
}

test('Stagger stops a zombie, adds pushes up, caps them and ends on its own', () => {
  const stagger = new Stagger({ maxPause: 0.5, maxPush: 1 });
  const out = { x: 0, z: 0 };
  assert.equal(stagger.active, false);
  stagger.hit(0.2, 0.4, 3, 0);
  stagger.hit(0.1, 0.4, 0, -2);
  assert.equal(stagger.pause, 0.2, 'the longer pause wins, they do not add');
  stagger.hit(0.1, 5, 1, 0);
  assert.ok(Math.hypot(stagger.pushX, stagger.pushZ) <= 1 + 1e-9, 'capped');
  stagger.hit(9, 0, 1, 0);
  assert.equal(stagger.pause, 0.5);
  let total = 0;
  while (stagger.active) {
    stagger.advance(0.05, out);
    total += Math.hypot(out.x, out.z);
  }
  assert.ok(total > 0.9 && total <= 1 + 1e-9, 'almost all of the push is spent: ' + total);
  assert.deepEqual([stagger.pause, stagger.pushX, stagger.pushZ], [0, 0, 0]);
  stagger.hit(0, 1, 1, 0);
  assert.equal(stagger.active, false, 'no pause, no stagger');
});

test('HitReaction grows with damage and a headshot stops them longer', () => {
  const reaction = HitReactions.standard().forDamage(dmg('pistol', 10));
  assert.ok(reaction.pushFor(60) > reaction.pushFor(10));
  assert.ok(reaction.pauseFor(60) > reaction.pauseFor(10));
  assert.ok(reaction.pauseFor(30, true) > reaction.pauseFor(30, false));
  assert.throws(() => new HitReaction({ pause: -1 }), RangeError);
  assert.throws(() => new HitReaction({ pause: 1, headPause: 0.5 }), RangeError);
});

test('HitReactions is a registry: weapon first, then kind, and nothing for fire or claws', () => {
  const table = HitReactions.standard();
  assert.ok(table.forDamage(dmg('katana', 70)));
  assert.equal(table.forDamage(dmg(null, 20, { kind: 'melee' })), null, 'a zombie claw');
  assert.equal(table.forDamage(dmg(null, 5, { kind: 'fire' })), null);
  assert.ok(table.forDamage(dmg(null, 40, { kind: 'explosion' })));
  const custom = new HitReaction({ pause: 1 });
  table.register('crossbow', custom);
  assert.equal(table.forDamage(dmg('crossbow', 5, { kind: 'explosion' })), custom);
  assert.throws(() => table.register('', custom), TypeError);
  assert.throws(() => table.register('x', {}), TypeError);
});

test('the melee weapons are ordered as the design says: katana steps back, bat sends further, saw pushes slowly', () => {
  const table = HitReactions.standard();
  const push = (id, amount) => table.forDamage(dmg(id, amount)).pushFor(amount);
  const katana = push('katana', 70);
  const bat = push('bat', 30);
  assert.ok(katana >= 0.8 && katana <= 1.2, 'about one step: ' + katana);
  assert.ok(bat > katana * 1.4, 'the bat sends them further');
  assert.ok(push('chainsaw', 20) < 0.15, 'one cut barely moves it');
  assert.ok(katana > push('pistol', 34) * 2.5);
  const saw = table.forDamage(dmg('chainsaw', 20));
  assert.ok(saw.pauseFor(20) > 0.1, 'longer than the 0.1 s between cuts, so it stays held');
  assert.ok(table.forDamage(dmg('katana', 70)).freeze >= 0.05 && table.forDamage(dmg('katana', 70)).shake > 0);
  assert.equal(table.forDamage(dmg('pistol', 34)).freeze, 0);
});

test('a bullet pushes a zombie straight away from the shooter and a hit while it reels adds up', () => {
  const { ctx, factory } = world();
  const zombie = steady(factory.create('walker', { x: 0, z: -3 }));
  ctx.enemies.push(zombie);
  strike(zombie, 'pistol', 34);
  assert.equal(zombie.stagger.active, true);
  const before = zombie.position.z;
  run(zombie, ctx, 0.5);
  const moved = before - zombie.position.z;
  assert.ok(moved > 0.1 && moved < 0.4, 'a bullet is a small step: ' + moved);
  assert.ok(Math.abs(zombie.position.x) < 1e-9);
  assert.equal(zombie.stagger.active, false, 'and then it walks again');
});

test('the zombie neither walks nor claws while it reels, and walks again after', () => {
  const { ctx, player, factory } = world();
  player.position.z = 0;
  const zombie = steady(factory.create('walker', { x: 0, z: -3 }));
  zombie.chaseTarget = player;
  ctx.enemies.push(zombie);
  const calls = [];
  zombie.brain = { update: () => calls.push(ctx.time) };
  strike(zombie, 'katana', 70);
  run(zombie, ctx, 0.25);
  assert.equal(calls.length, 0, 'the brain waits');
  run(zombie, ctx, 0.5);
  assert.ok(calls.length > 0, 'and takes over after');
});

test('a katana cut pushes about a step, a bat further, the shotgun at point blank also shoves, the saw creeps', () => {
  const distance = (weaponId, amount, times = 1, gap = 0) => {
    const { ctx, factory } = world();
    const zombie = steady(factory.create('walker', { x: 0, z: -3 }));
    ctx.enemies.push(zombie);
    for (let index = 0; index < times; index++) {
      strike(zombie, weaponId, amount);
      if (gap) run(zombie, ctx, gap);
    }
    run(zombie, ctx, 1);
    return Math.abs(zombie.position.z + 3);
  };
  const katana = distance('katana', 70);
  const bat = distance('bat', 30);
  assert.ok(katana > 0.7 && katana < 1.2, 'katana ' + katana);
  assert.ok(bat > katana * 1.3 && bat > 1.5 && bat < 2.1, 'bat ' + bat);
  const batReaction = HitReactions.standard().forDamage(dmg('bat', 30));
  assert.ok(batReaction.pauseFor(30) > 0.3 && batReaction.pauseFor(30) < 0.6, 'a brief stagger');
  const pellets = distance('shotgun', 15, 9);
  assert.ok(pellets > 0.9 && pellets <= 2 + 1e-6, 'a point-blank blast shoves: ' + pellets);
  assert.ok(distance('shotgun', 15, 2) < 0.5, 'a couple of pellets only flinch');
  const saw = distance('chainsaw', 20, 10, 0.1);
  assert.ok(saw > 0.4 && saw < 1.0, 'the saw pushes slowly over a second of cutting: ' + saw);
});

test('while the chainsaw keeps cutting the zombie stays held; it walks on after the last cut', () => {
  const { ctx, factory } = world();
  const zombie = steady(factory.create('walker', { x: 0, z: -3 }));
  ctx.enemies.push(zombie);
  for (let cut = 0; cut < 10; cut++) {
    strike(zombie, 'chainsaw', 20);
    run(zombie, ctx, 0.1);
    assert.equal(zombie.stagger.active, true, 'cut ' + cut);
  }
  run(zombie, ctx, 0.3);
  assert.equal(zombie.stagger.active, false);
});

test('a tank barely moves, a runner moves more than a walker', () => {
  const pushed = type => {
    const { ctx, factory } = world();
    const zombie = steady(factory.create(type, { x: 0, z: -3 }));
    ctx.enemies.push(zombie);
    strike(zombie, 'bat', 45);
    run(zombie, ctx, 1);
    return Math.abs(zombie.position.z + 3);
  };
  assert.ok(pushed('tank') < pushed('walker') * 0.2);
  assert.ok(pushed('runner') > pushed('walker'));
});

test('a wall stops the knockback and a killing blow does not rock the corpse', () => {
  const { ctx, factory } = world({ walls: [new Aabb(-3, 0, -3.8, 3, 3, -3.6, 'wall')] });
  const zombie = steady(factory.create('walker', { x: 0, z: -3 }));
  ctx.enemies.push(zombie);
  strike(zombie, 'bat', 45);
  run(zombie, ctx, 1);
  assert.ok(zombie.position.z > -3.6 - zombie.radius - 1e-6, 'did not go through the wall');
  const other = factory.create('walker', { x: 1, z: -3 });
  ctx.enemies.push(other);
  strike(other, 'bat', 500);
  assert.equal(other.stagger.active, false);
});

test('only a player\'s hit rocks a zombie: claws, friendly fire and unknown shooters do nothing', () => {
  const { ctx, factory } = world();
  const zombie = factory.create('walker', { x: 0, z: -3 });
  ctx.enemies.push(zombie);
  zombie.damageable.takeDamage(new DamageInfo({ amount: 5, sourceId: 'enemy-99', targetId: zombie.id, kind: 'explosion' }));
  assert.equal(zombie.stagger.active, false);
  zombie.damageable.takeDamage(new DamageInfo({ amount: 5, sourceId: 'p1', targetId: zombie.id, kind: 'fire' }));
  assert.equal(zombie.stagger.active, false);
  zombie.damageable.takeDamage(new DamageInfo({ amount: 5, sourceId: 'p1', targetId: zombie.id, kind: 'explosion' }));
  assert.equal(zombie.stagger.active, true);
});

test('a pooled zombie comes back not reeling, and dispose stops listening', () => {
  const { ctx, factory, system } = world();
  const zombie = factory.create('walker', { x: 0, z: -3 });
  strike(zombie, 'bat', 10);
  assert.equal(zombie.stagger.active, true);
  factory.release(zombie);
  const again = factory.create('walker', { x: 0, z: -3 });
  assert.equal(again, zombie);
  assert.equal(again.stagger.active, false);
  system.dispose();
  strike(again, 'bat', 10);
  assert.equal(again.stagger.active, false);
  assert.equal(ctx.events.emit(EVENTS.ENTITY_DAMAGED, {}), 0);
});
