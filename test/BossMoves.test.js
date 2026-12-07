import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { BOSS_RULES } from '../web/js/enemies/boss/BossRules.js';
import { BossMove, MOVE_STAGE } from '../web/js/enemies/boss/BossMove.js';
import { SwipeMove } from '../web/js/enemies/boss/SwipeMove.js';
import { SlamMove } from '../web/js/enemies/boss/SlamMove.js';
import { ChargeMove } from '../web/js/enemies/boss/ChargeMove.js';

const DT = 1 / 30;

function world() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const ctx = { time: 0, collision, events: new EventBus(), players: [] };
  const damage = [];
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => damage.push(info));
  return { ctx, damage };
}

function boss(x = 0, z = 0, extra = {}) {
  return { id: 'boss-1', position: { x, y: 0, z }, radius: 0.35, height: 1.8, hitRadius: 0.77,
    damageScale: 1, cooldownScale: 1, ...extra };
}

function player(ctx, id, x, z, { alive = true, downed = false } = {}) {
  const added = { id, position: { x, y: 0, z }, body: { radius: 0.35 }, downed, damageable: { alive } };
  ctx.players.push(added);
  return added;
}

/** Runs the move until it is idle again; returns how many seconds that took. */
function runOut(move, actor, ctx, limit = 20) {
  let seconds = 0;
  while (seconds < limit) {
    ctx.time += DT;
    seconds += DT;
    if (!move.update(actor, DT, ctx)) return seconds;
  }
  throw new Error('move never ended');
}

test('BossMove is abstract and validates its timing', () => {
  assert.throws(() => new BossMove({ kind: 'x', windup: 1, recover: 1, cooldown: 1 }), /abstract/);
  class Poke extends BossMove {}
  assert.throws(() => new Poke({ kind: '', windup: 1, recover: 1, cooldown: 1 }), TypeError);
  assert.throws(() => new Poke({ kind: 'poke', windup: -1, recover: 1, cooldown: 1 }), RangeError);
  assert.throws(() => new Poke({ kind: 'poke', windup: 1, recover: NaN, cooldown: 1 }), RangeError);
  const poke = new Poke({ kind: 'poke', windup: 0, recover: 0, cooldown: 0 });
  assert.throws(() => poke.reaches(), /Implement/);
  assert.throws(() => poke.strike(), /Implement/);
  assert.equal(poke.telegraph(boss(), {}), null);
});

test('a move goes wind-up, active, recover, then waits out its cooldown (scaled by the boss)', () => {
  const { ctx } = world();
  const stages = [];
  class Poke extends BossMove {
    reaches() { return true; }
    strike() { stages.push('strike@' + ctx.time.toFixed(2)); }
  }
  const poke = new Poke({ kind: 'poke', windup: 0.5, recover: 0.3, cooldown: 2 });
  const actor = boss();
  const target = player(ctx, 'p', 1, 0);
  assert.equal(poke.busy, false);
  assert.equal(poke.progress, 0);
  assert.equal(poke.canStart(actor, target, ctx), true);
  poke.start(actor, target, ctx);
  assert.equal(poke.stage, MOVE_STAGE.WINDUP);
  assert.equal(poke.canStart(actor, target, ctx), false, 'not while busy');
  ctx.time += 0.25;
  poke.update(actor, 0.25, ctx);
  assert.equal(poke.progress, 0.5);
  assert.equal(stages.length, 0);
  ctx.time += 0.25;
  poke.update(actor, 0.25, ctx);
  assert.equal(poke.stage, MOVE_STAGE.RECOVER);
  assert.deepEqual(stages, ['strike@0.50']);
  assert.equal(poke.progress, 1);
  ctx.time += 0.3;
  assert.equal(poke.update(actor, 0.3, ctx), false);
  assert.equal(poke.stage, MOVE_STAGE.IDLE);
  assert.equal(poke.readyAt, ctx.time + 2);
  assert.equal(poke.canStart(actor, target, ctx), false, 'cooling down');
  ctx.time += 2;
  assert.equal(poke.canStart(actor, target, ctx), true);
  assert.equal(poke.canStart(actor, { ...target, downed: true }, ctx), false, 'never on a downed player');
  assert.equal(poke.canStart(actor, null, ctx), false);

  poke.start(actor, target, ctx);
  runOut(poke, { ...actor, cooldownScale: 0.65 }, ctx);
  assert.ok(Math.abs(poke.readyAt - ctx.time - 1.3) < 1e-9, 'phase 2 shortens the cooldown');
  poke.start(actor, target, ctx);
  poke.reset();
  assert.equal(poke.busy, false);
  assert.equal(poke.readyAt, -Infinity);
  assert.equal(poke.target, null);
});

test('swipe hits the chased player in reach for swipeDamage after its wind-up, through DamageInfo', () => {
  const { ctx, damage } = world();
  const swipe = new SwipeMove(BOSS_RULES);
  const actor = boss();
  const near = player(ctx, 'near', 1.5, 0);
  assert.equal(swipe.kind, 'swipe');
  assert.equal(swipe.canStart(actor, near, ctx), true);
  swipe.start(actor, near, ctx);
  assert.equal(swipe.telegraph(actor, {}), null, 'a swipe has no area warning');
  let seconds = 0;
  while (damage.length === 0 && seconds < 5) { ctx.time += DT; seconds += DT; swipe.update(actor, DT, ctx); }
  assert.ok(Math.abs(seconds - BOSS_RULES.swipeWindup) < DT + 1e-9);
  assert.equal(damage.length, 1);
  assert.ok(damage[0] instanceof DamageInfo);
  assert.deepEqual({ amount: damage[0].amount, sourceId: damage[0].sourceId, targetId: damage[0].targetId },
    { amount: BOSS_RULES.swipeDamage, sourceId: 'boss-1', targetId: 'near' });
  runOut(swipe, actor, ctx);
  assert.equal(damage.length, 1, 'one blow per swipe');
});

test('swipe reach grows with the boss body, misses a player who stepped back, and stops at walls', () => {
  const { ctx, damage } = world();
  const swipe = new SwipeMove(BOSS_RULES);
  const actor = boss();
  const reach = 0.77 + 0.35 + BOSS_RULES.swipeReach;
  assert.equal(swipe.canStart(actor, player(ctx, 'edge', reach - 0.01, 0), ctx), true);
  assert.equal(swipe.canStart(actor, player(ctx, 'far', reach + 0.01, 0), ctx), false);
  const dodger = player(ctx, 'dodger', 1.5, 0);
  swipe.start(actor, dodger, ctx);
  dodger.position.x = 5;
  runOut(swipe, actor, ctx);
  assert.equal(damage.length, 0, 'stepped out of reach during the wind-up');

  ctx.time += 10;
  ctx.collision.add(new Aabb(0.9, 0, -2, 1.0, 3, 2));
  assert.equal(swipe.canStart(actor, player(ctx, 'behind', 1.5, 0), ctx), false, 'not through a wall');
});

test('a move hurts more on a harder difficulty (boss damageScale)', () => {
  const { ctx, damage } = world();
  const swipe = new SwipeMove(BOSS_RULES);
  const actor = boss(0, 0, { damageScale: 1.5 });
  swipe.start(actor, player(ctx, 'p', 1, 0), ctx);
  runOut(swipe, actor, ctx);
  assert.equal(damage[0].amount, BOSS_RULES.swipeDamage * 1.5);
});

test('slam warns for its wind-up with a ring on the boss, then hurts every standing player in its radius with a clear line', () => {
  const { ctx, damage } = world();
  const slam = new SlamMove(BOSS_RULES);
  const actor = boss(2, -1);
  const target = player(ctx, 'target', 4, -1);
  const edge = player(ctx, 'edge', 2, -1 + BOSS_RULES.slamRadius + 0.3);
  const outside = player(ctx, 'outside', 2 - BOSS_RULES.slamRadius - 0.5, -1);
  const covered = player(ctx, 'covered', 2, -4);
  const downed = player(ctx, 'downed', 1, -1, { alive: false, downed: true });
  ctx.collision.add(new Aabb(1, 0, -3, 3, 3, -2.8));
  assert.equal(slam.canStart(actor, target, ctx), true);
  assert.equal(slam.canStart(actor, { ...target, position: { x: 2 + BOSS_RULES.slamTrigger + 0.1, y: 0, z: -1 } }, ctx), false);
  assert.equal(slam.telegraph(actor, {}), null, 'no warning before it starts');
  slam.start(actor, target, ctx);
  const out = {};
  let seconds = 0;
  while (damage.length === 0 && seconds < 5) {
    const warning = slam.telegraph(actor, out);
    assert.equal(warning, out, 'writes into the reused object');
    assert.deepEqual({ ...warning, progress: 0 }, { kind: 'slam', x: 2, z: -1, toX: 2, toZ: -1, radius: BOSS_RULES.slamRadius, progress: 0 });
    assert.ok(warning.progress >= 0 && warning.progress <= 1);
    ctx.time += DT; seconds += DT;
    slam.update(actor, DT, ctx);
  }
  assert.ok(Math.abs(seconds - BOSS_RULES.slamWindup) < DT + 1e-9, 'the whole wind-up of warning');
  assert.equal(slam.telegraph(actor, out), null, 'no warning once it lands');
  assert.deepEqual(damage.map(info => [info.targetId, info.amount]).sort(), [['edge', BOSS_RULES.slamDamage], ['target', BOSS_RULES.slamDamage]]);
  void outside; void covered; void downed;
  runOut(slam, actor, ctx);
  assert.equal(damage.length, 2, 'one hit per slam');
});

test('charge only starts at a player in its range with a clear line', () => {
  const { ctx } = world();
  const charge = new ChargeMove(BOSS_RULES);
  const actor = boss();
  assert.equal(charge.canStart(actor, player(ctx, 'close', BOSS_RULES.chargeMinRange - 0.5, 0), ctx), false);
  assert.equal(charge.canStart(actor, player(ctx, 'mid', 10, 0), ctx), true);
  assert.equal(charge.canStart(actor, player(ctx, 'far', BOSS_RULES.chargeMaxRange + 0.5, 0), ctx), false);
  ctx.collision.add(new Aabb(-1, 0, 4, 1, 3, 4.5));
  assert.equal(charge.canStart(actor, player(ctx, 'covered', 0, 10), ctx), false);
});

test('charge warns with a lane for its wind-up, then dashes at where the target stood and hurts once per player', () => {
  const { ctx, damage } = world();
  const charge = new ChargeMove(BOSS_RULES);
  const actor = boss();
  const target = player(ctx, 'target', 10, 0);
  const bystander = player(ctx, 'bystander', 5, 0.5);
  const aside = player(ctx, 'aside', 5, 4);
  charge.start(actor, target, ctx);
  target.position.z = 6;
  const out = {};
  let seconds = 0;
  while (charge.windingUp) {
    const warning = charge.telegraph(actor, out);
    assert.equal(warning.kind, 'charge');
    assert.deepEqual([warning.x, warning.z, warning.toX, warning.toZ, warning.radius],
      [0, 0, 10 + BOSS_RULES.chargeOvershoot, 0, 0.77]);
    assert.equal(actor.position.x, 0, 'does not move while winding up');
    ctx.time += DT; seconds += DT;
    charge.update(actor, DT, ctx);
  }
  assert.ok(Math.abs(seconds - BOSS_RULES.chargeWindup) < DT + 1e-9);
  assert.equal(charge.telegraph(actor, out), null);
  // the bystander keeps stepping into the boss's path: still only one hit
  while (charge.stage === MOVE_STAGE.ACTIVE) {
    bystander.position.x = actor.position.x;
    ctx.time += DT;
    charge.update(actor, DT, ctx);
  }
  assert.ok(Math.abs(actor.position.x - (10 + BOSS_RULES.chargeOvershoot)) < 1e-6, 'went straight at where the target stood, a little past');
  assert.ok(Math.abs(actor.position.z) < 1e-6, 'ignored where the target ran to');
  assert.deepEqual(damage.map(info => [info.targetId, info.amount]), [['bystander', BOSS_RULES.chargeDamage]]);
  void aside;
  runOut(charge, actor, ctx);
  assert.equal(damage.length, 1);

  // a second charge may hit the same player again
  ctx.time += 20;
  actor.position.x = 0;
  bystander.position.x = 5;
  bystander.position.z = 0;
  target.position.z = 0;
  charge.start(actor, target, ctx);
  runOut(charge, actor, ctx);
  assert.deepEqual(damage.map(info => info.targetId), ['bystander', 'bystander', 'target']);
});

test('charge stops at a wall: a wall seen at the wind-up shortens the lane, one that appears later still stops it', () => {
  const { ctx } = world();
  const charge = new ChargeMove(BOSS_RULES);
  const actor = boss();
  const target = player(ctx, 'target', 10, 0);
  ctx.collision.add(new Aabb(11, 0, -2, 11.5, 3, 2));
  charge.start(actor, target, ctx);
  assert.ok(charge.toX < 11 - 0.3 && charge.toX > 10, 'lane ends at the wall, not inside it');
  runOut(charge, actor, ctx);
  assert.ok(actor.position.x <= 11 - actor.radius + 1e-6);

  ctx.time += 20;
  actor.position.x = 0;
  target.position.x = -10;
  charge.start(actor, target, ctx);
  ctx.collision.add(new Aabb(-6, 0, -2, -5.5, 3, 2));
  runOut(charge, actor, ctx);
  assert.ok(Math.abs(actor.position.x - (-5.5 + actor.radius)) < 0.01, 'stopped against the new wall');
  assert.ok(charge.travelled < charge.distance, 'ended early');
});
