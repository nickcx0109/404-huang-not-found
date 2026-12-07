import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { EVENTS } from '../web/js/game/events.js';
import { BOSS_RULES, bossRules } from '../web/js/enemies/boss/BossRules.js';
import { BossMove, MOVE_STAGE } from '../web/js/enemies/boss/BossMove.js';
import { SummonMove } from '../web/js/enemies/boss/SummonMove.js';

const DT = 1 / 30;
const AREA = { x: -20, z: -20, r: 2 };
/** The shipped boss sends nobody next to a player (G104); the ring tests ask for half to keep that code covered. */
const RING = bossRules({ summonNearShare: 0.5 });

function seeded(seed = 5) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** A context whose ENEMY_SPAWN_REQUESTED is answered like the session does, with plain records. */
function world({ answer = true, areas = [AREA] } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  const ctx = {
    time: 0, collision, events: new EventBus(), players: [], enemies: [], rng: seeded(),
    pathFinder: { radius: 0.35, height: 1.8 }, level: { spawns: { zombies: areas } },
  };
  const requests = [];
  ctx.events.on(EVENTS.ENEMY_SPAWN_REQUESTED, request => {
    requests.push({ ...request });
    if (!answer) return;
    request.enemy = { type: request.type, position: { x: request.x, y: 0, z: request.z }, active: true, damageable: { alive: true } };
    ctx.enemies.push(request.enemy);
  });
  return { ctx, requests };
}

function boss(ctx, x = 0, z = 0, extra = {}) {
  const actor = { id: 'boss-1', position: { x, y: 0, z }, radius: 0.35, height: 1.8, hitRadius: 2.8,
    damageScale: 1, cooldownScale: 1, phase: 1, active: true, damageable: { alive: true }, ...extra };
  ctx.enemies.push(actor);
  return actor;
}

function player(ctx, id, x, z, { alive = true, downed = false } = {}) {
  const added = { id, position: { x, y: 0, z }, body: { radius: 0.35 }, downed, damageable: { alive } };
  ctx.players.push(added);
  return added;
}

/** Starts the move once its opening has passed and runs it to the end; returns the seconds it took. */
function summon(move, actor, target, ctx) {
  move.canStart(actor, target, ctx);
  ctx.time = Math.max(ctx.time, move.readyAt);
  assert.equal(move.canStart(actor, target, ctx), true);
  move.start(actor, target, ctx);
  let seconds = 0;
  while (seconds < 20) {
    ctx.time += DT;
    seconds += DT;
    if (!move.update(actor, DT, ctx)) return seconds;
  }
  throw new Error('summon never ended');
}

const small = (ctx, actor) => ctx.enemies.filter(enemy => enemy !== actor);

test('SummonMove is a BossMove of kind summon with its timing from the rules', () => {
  const move = new SummonMove(BOSS_RULES);
  assert.ok(move instanceof BossMove);
  assert.equal(move.kind, 'summon');
  assert.deepEqual([move.windup, move.recover, move.cooldown], [BOSS_RULES.summonWindup, BOSS_RULES.summonRecover, BOSS_RULES.summonCooldown]);
  assert.ok(move.windup >= 1.2, 'a long, readable roar');
});

test('the first summon waits for the opening, counted from the first time it is asked; then any distance will do', () => {
  const { ctx } = world();
  const move = new SummonMove(BOSS_RULES);
  const actor = boss(ctx);
  const far = player(ctx, 'far', 0, 29);
  ctx.time = 7;
  assert.equal(move.canStart(actor, far, ctx), false, 'the opening starts now');
  assert.equal(move.readyAt, 7 + BOSS_RULES.summonOpening);
  ctx.time = 7 + BOSS_RULES.summonOpening - 0.1;
  assert.equal(move.canStart(actor, far, ctx), false);
  ctx.time = 7 + BOSS_RULES.summonOpening;
  assert.equal(move.canStart(actor, far, ctx), true, 'far across the roof');
  assert.equal(move.canStart(actor, player(ctx, 'near', 1, 0), ctx), true, 'and right beside it');
  assert.equal(move.canStart(actor, player(ctx, 'downed', 1, 0, { alive: false, downed: true }), ctx), false);
  move.reset();
  assert.equal(move.readyAt, -Infinity, 'a fresh boss life opens again');
});

test('the boss roars for the wind-up with a ring round itself, and nothing comes before it ends', () => {
  const { ctx, requests } = world();
  const move = new SummonMove(BOSS_RULES);
  const actor = boss(ctx, 3, -2);
  const target = player(ctx, 'p', 3, 10);
  assert.equal(move.telegraph(actor, {}), null, 'no warning before it starts');
  move.canStart(actor, target, ctx);
  ctx.time = move.readyAt;
  move.start(actor, target, ctx);
  const out = {};
  let seconds = 0;
  while (move.windingUp) {
    const warning = move.telegraph(actor, out);
    assert.equal(warning, out, 'writes into the reused object');
    assert.deepEqual({ ...warning, progress: 0 }, { kind: 'summon', x: 3, z: -2, toX: 3, toZ: -2, radius: BOSS_RULES.summonRadius, progress: 0 });
    assert.ok(warning.progress >= 0 && warning.progress <= 1);
    assert.equal(requests.length, 0);
    ctx.time += DT; seconds += DT;
    move.update(actor, DT, ctx);
  }
  assert.ok(Math.abs(seconds - BOSS_RULES.summonWindup) < DT + 1e-9);
  assert.equal(move.telegraph(actor, out), null, 'no warning once the horde comes');
  assert.equal(requests.length, BOSS_RULES.summonCount);
  assert.ok(requests.every(request => request.sourceId === 'boss-1'));
});

test('phase 1 brings summonCount, phase 2 phaseTwoSummonCount, a share of them runners, and the cooldown scales', () => {
  const { ctx } = world();
  const move = new SummonMove(BOSS_RULES);
  const actor = boss(ctx);
  const target = player(ctx, 'p', 0, 12);
  summon(move, actor, target, ctx);
  assert.equal(move.summoned.length, BOSS_RULES.summonCount);
  assert.equal(move.summoned.filter(enemy => enemy.type === 'runner').length, Math.floor(BOSS_RULES.summonCount * BOSS_RULES.summonRunnerShare));
  assert.ok(move.summoned.every(enemy => enemy.type === 'runner' || enemy.type === 'walker'));
  assert.ok(Math.abs(move.readyAt - (ctx.time + BOSS_RULES.summonCooldown)) < 1e-9);

  for (const enemy of small(ctx, actor)) enemy.damageable.alive = false;
  actor.phase = 2;
  actor.cooldownScale = 0.65;
  summon(move, actor, target, ctx);
  assert.equal(move.summoned.length, BOSS_RULES.phaseTwoSummonCount);
  assert.ok(Math.abs(move.readyAt - (ctx.time + BOSS_RULES.summonCooldown * 0.65)) < 1e-9);
});

test('half come on a ring round the player it chases, clear of every player and of its body; the rest at the spawn areas', () => {
  const { ctx } = world();
  const move = new SummonMove(RING);
  const actor = boss(ctx, 0, 0);
  const target = player(ctx, 'target', 0, 9);
  const mate = player(ctx, 'mate', 4, 9);
  summon(move, actor, target, ctx);
  const near = move.summoned.filter(enemy => Math.hypot(enemy.position.x - AREA.x, enemy.position.z - AREA.z) > AREA.r + 1e-9);
  const areas = move.summoned.filter(enemy => !near.includes(enemy));
  assert.equal(near.length, Math.round(RING.summonCount * RING.summonNearShare));
  assert.equal(areas.length, RING.summonCount - near.length);
  for (const enemy of near) {
    const { x, z } = enemy.position;
    const fromTarget = Math.hypot(x - target.position.x, z - target.position.z);
    assert.ok(fromTarget >= BOSS_RULES.summonRingMin - 1e-9 && fromTarget <= BOSS_RULES.summonRingMax + 1e-9, 'on the ring: ' + fromTarget);
    assert.ok(Math.hypot(x - mate.position.x, z - mate.position.z) >= 3, 'not on top of another player');
    assert.ok(Math.hypot(x - actor.position.x, z - actor.position.z) >= actor.hitRadius + 1, 'not inside the boss');
  }
});

test('ring points stay inside the bounds and out of colliders, and fall back to the spawn areas when none fit', () => {
  const { ctx } = world();
  // A player in a corner, walled in on the open sides: no free point on the ring.
  ctx.collision.add(new Aabb(14, 0, 14, 30, 3, 24.5));
  ctx.collision.add(new Aabb(14, 0, 24.5, 24.5, 3, 30));
  const move = new SummonMove(RING);
  const actor = boss(ctx, 0, 0);
  const target = player(ctx, 'cornered', 27, 27);
  summon(move, actor, target, ctx);
  assert.equal(move.summoned.length, BOSS_RULES.summonCount);
  for (const enemy of move.summoned) {
    assert.ok(Math.hypot(enemy.position.x - AREA.x, enemy.position.z - AREA.z) <= AREA.r + 1e-9, 'all from the spawn area');
  }

  const open = world();
  const second = new SummonMove(RING);
  const edge = player(open.ctx, 'edge', 29, 0);
  summon(second, boss(open.ctx, -10, 0), edge, open.ctx);
  for (const enemy of second.summoned) {
    assert.ok(enemy.position.x + 0.35 <= 30 && enemy.position.x - 0.35 >= -30, 'inside the bounds');
    assert.ok(!open.ctx.collision.hit(enemy.position.x, enemy.position.z, 0.35, 0, 1.8));
  }
});

test('the shipped rules bring every zombie from the spawn areas, none on a ring round the player (G104)', () => {
  const { ctx } = world();
  const move = new SummonMove(BOSS_RULES);
  assert.equal(BOSS_RULES.summonNearShare, 0);
  summon(move, boss(ctx, 0, 0), player(ctx, 'target', 0, 9), ctx);
  assert.equal(move.summoned.length, BOSS_RULES.summonCount);
  for (const enemy of move.summoned) {
    assert.ok(Math.hypot(enemy.position.x - AREA.x, enemy.position.z - AREA.z) <= AREA.r + 1e-9, 'from the spawn area');
  }
});

test('the field never goes above the cap, and a full field does not start a summon at all', () => {
  const { ctx } = world();
  const move = new SummonMove(bossRules({ summonCap: 13 }));
  const actor = boss(ctx);
  const target = player(ctx, 'p', 0, 12);
  summon(move, actor, target, ctx);
  assert.equal(small(ctx, actor).length, 10);
  ctx.time = move.readyAt;
  summon(move, actor, target, ctx);
  assert.equal(move.summoned.length, 3, 'only what the cap leaves');
  assert.equal(small(ctx, actor).length, 13);
  ctx.time = move.readyAt;
  assert.equal(move.canStart(actor, target, ctx), false, 'a full field: no roar');
  small(ctx, actor)[0].damageable.alive = false;
  assert.equal(move.canStart(actor, target, ctx), true, 'dead zombies do not count');
  assert.equal(move.due(actor, ctx), 1);
});

test('a target downed during the roar: everything comes from the spawn areas; nobody answering spawns nothing', () => {
  const { ctx } = world();
  const move = new SummonMove(BOSS_RULES);
  const actor = boss(ctx);
  const target = player(ctx, 'p', 0, 12);
  move.canStart(actor, target, ctx);
  ctx.time = move.readyAt;
  move.start(actor, target, ctx);
  target.downed = true;
  while (move.update(actor, DT, ctx)) ctx.time += DT;
  assert.equal(move.summoned.length, BOSS_RULES.summonCount);
  assert.ok(move.summoned.every(enemy => Math.hypot(enemy.position.x - AREA.x, enemy.position.z - AREA.z) <= AREA.r + 1e-9));

  const silent = world({ answer: false });
  const lonely = new SummonMove(BOSS_RULES);
  const quiet = boss(silent.ctx);
  summon(lonely, quiet, player(silent.ctx, 'p', 0, 12), silent.ctx);
  assert.equal(silent.requests.length, BOSS_RULES.summonCount, 'it asked');
  assert.deepEqual(lonely.summoned, [], 'but nothing came');
  assert.equal(lonely.stage, MOVE_STAGE.IDLE);
});

test('runners are spread through the batch', () => {
  const move = new SummonMove(bossRules({ summonRunnerShare: 0.3 }));
  const kinds = Array.from({ length: 10 }, (_, index) => move.runnerAt(index) ? 'R' : 'w').join('');
  assert.equal(kinds, 'wwwRwwRwwR');
  assert.equal(new SummonMove(bossRules({ summonRunnerShare: 0 })).runnerAt(0), false);
  assert.equal(new SummonMove(bossRules({ summonRunnerShare: 1 })).runnerAt(5), true);
});
