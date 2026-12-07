import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { EVENTS } from '../web/js/game/events.js';
import { BOSS_RULES, bossRules } from '../web/js/enemies/boss/BossRules.js';
import { SpitMove } from '../web/js/enemies/boss/SpitMove.js';
import { BossMove } from '../web/js/enemies/boss/BossMove.js';
import { AcidGlob } from '../web/js/effects/AcidGlob.js';
import { AcidPool } from '../web/js/effects/AcidPool.js';
import { CastViews } from '../web/js/views/casts/CastViews.js';
import { SnapshotWriter } from '../server/game/SnapshotWriter.js';
import { parseServerMessage } from '../web/js/net/protocol.js';

const DT = 1 / 60;

function world() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
  const ctx = { time: 0, collision, events: new EventBus(), players: [], enemies: [], effects: [] };
  const damage = [];
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => damage.push(info));
  return { ctx, damage };
}

function boss(x = 0, z = 0, extra = {}) {
  return { id: 'boss-1', position: { x, y: 0, z }, radius: 0.35, height: 1.8, headHeight: 12, hitRadius: 2.8,
    damageScale: 1, cooldownScale: 1, ...extra };
}

function player(ctx, id, x, z, { alive = true, downed = false } = {}) {
  const added = { id, position: { x, y: 0, z }, body: { radius: 0.35 }, downed, damageable: { alive } };
  ctx.players.push(added);
  return added;
}

/** Steps the move and every effect it made, like GameSession does, for `seconds`. */
function run(ctx, actor, move, seconds) {
  for (let t = 0; t < seconds; t += DT) {
    ctx.time += DT;
    move.update(actor, DT, ctx);
    for (let index = 0; index < ctx.effects.length; index++) {
      if (ctx.effects[index].update(DT, ctx)) continue;
      ctx.effects.splice(index--, 1);
    }
  }
}

test('the spit is a BossMove used at range with a clear line, and its rules are checked', () => {
  const { ctx } = world();
  const move = new SpitMove(BOSS_RULES);
  assert.ok(move instanceof BossMove);
  assert.equal(move.kind, 'spit');
  assert.equal(move.canStart(boss(), player(ctx, 'near', 0, -3), ctx), false, 'too close');
  assert.equal(move.canStart(boss(), player(ctx, 'mid', 0, -12), ctx), true);
  assert.equal(move.canStart(boss(), player(ctx, 'far', 0, -BOSS_RULES.spitMaxRange - 1), ctx), false, 'too far');
  ctx.collision.add(new Aabb(-2, 0, -8, 2, 3, -7));
  assert.equal(move.canStart(boss(), ctx.players[1], ctx), false, 'a wall in between');
  assert.throws(() => bossRules({ spitMinRange: 30 }), /Spit range/);
  assert.throws(() => bossRules({ spitFlight: 0 }), RangeError);
});

test('it warns with the pool\'s ring where the player stood, then spits a glob that lands there and leaves a pool', () => {
  const { ctx } = world();
  const actor = boss();
  const target = player(ctx, 'p1', 4, -12);
  const move = new SpitMove(BOSS_RULES);
  move.start(actor, target, ctx);
  const warning = move.telegraph(actor, {});
  assert.deepEqual([warning.kind, warning.x, warning.z, warning.toX, warning.toZ, warning.radius],
    ['spit', 0, 0, 4, -12, BOSS_RULES.spitPoolRadius]);
  target.position.x = 20; // the aim does not follow the player once it rears back
  run(ctx, actor, move, BOSS_RULES.spitWindup + DT);
  assert.equal(move.telegraph(actor, {}), null, 'no warning once it spat');
  assert.ok(move.glob instanceof AcidGlob);
  assert.equal(ctx.effects[0], move.glob);
  assert.ok(move.glob.position.y > 10, 'from its mouth');
  run(ctx, actor, move, BOSS_RULES.spitFlight + 0.05);
  const pool = ctx.effects.find(effect => effect instanceof AcidPool);
  assert.ok(pool, 'the glob burst into a pool');
  assert.equal(ctx.effects.includes(move.glob), false);
  assert.ok(Math.hypot(pool.position.x - 4, pool.position.z + 12) < 0.3, `landed at ${pool.position.x}, ${pool.position.z}`);
  assert.equal(pool.radius, BOSS_RULES.spitPoolRadius);
});

test('the glob bursts on a wall in its way', () => {
  const { ctx } = world();
  ctx.collision.add(new Aabb(-3, 0, -7, 3, 30, -6));
  const glob = new AcidGlob({ position: { x: 0, y: 12, z: 0 }, velocity: { x: 0, y: 0, z: -10 }, ownerId: 'b' });
  let alive = true;
  for (let t = 0; t < 2 && alive; t += DT) alive = glob.update(DT, ctx);
  assert.equal(alive, false);
  assert.equal(ctx.effects.length, 1);
  assert.ok(ctx.effects[0] instanceof AcidPool);
});

test('the pool burns standing players in it every tick for its seconds, and nobody else', () => {
  const { ctx, damage } = world();
  player(ctx, 'in', 2.5, 0);       // the edge of the body is inside 3 m
  player(ctx, 'out', 4, 0);
  player(ctx, 'down', 0, 0, { downed: true });
  const high = player(ctx, 'high', 0, 0);
  high.position.y = 3;
  ctx.enemies.push({ id: 'z1', position: { x: 0, y: 0, z: 0 }, radius: 0.35, damageable: { alive: true } });
  const pool = new AcidPool({ x: 0, y: 0, z: 0 }, 0, 'boss-1', { radius: 3, seconds: 2, damagePerSecond: 10, tickSeconds: 0.5 });
  let alive = true;
  while (alive) {
    ctx.time += DT;
    alive = pool.update(DT, ctx);
  }
  assert.ok(Math.abs(ctx.time - 2) < 0.05);
  assert.deepEqual([...new Set(damage.map(info => info.targetId))], ['in']);
  assert.equal(damage.length, 4);
  for (const info of damage) {
    assert.equal(info.amount, 5);
    assert.equal(info.kind, 'acid');
    assert.equal(info.sourceId, 'boss-1');
    assert.equal(info.friendlyFire, false);
  }
  assert.throws(() => new AcidPool({ x: 0, z: 0 }, 0, null, { radius: 0 }), RangeError);
});

test('a stronger boss (difficulty) spits a stronger acid', () => {
  const { ctx, damage } = world();
  const actor = boss(0, 0, { damageScale: 2 });
  const target = player(ctx, 'p1', 0, -10);
  const move = new SpitMove(BOSS_RULES);
  move.start(actor, target, ctx);
  run(ctx, actor, move, BOSS_RULES.spitWindup + BOSS_RULES.spitFlight + 1.1);
  assert.ok(damage.length > 0, 'the player who stayed is burnt');
  assert.equal(damage[0].amount, BOSS_RULES.spitDamagePerSecond * 2 * 0.5);
});

test('online: the glob and the pool are listed in the snapshot with the pool\'s radius', () => {
  const writer = new SnapshotWriter();
  const glob = new AcidGlob({ position: { x: 1, y: 9, z: 2 }, velocity: { x: 0, y: 0, z: 0 } });
  const pool = new AcidPool({ x: 3, y: 0, z: 4 }, 0, 'boss-1', { radius: 3 });
  const listed = writer.effects({ context: { effects: [glob, pool] } });
  assert.deepEqual(listed.map(effect => effect.kind), ['acid', 'acidPool']);
  assert.equal(listed[0].radius, undefined);
  assert.equal(listed[1].radius, 3);
  const cast = writer.cast({ kind: 'spit', x: 0, z: 0, toX: 4, toZ: -12, radius: 3, progress: 0.5 });
  assert.deepEqual([cast.kind, cast.toX, cast.toZ, cast.radius], ['spit', 4, -12, 3]);
  const snapshot = { t: 'snapshot', tick: 1, time: 0, ack: 0, state: 'playing', wave: 0, kills: 0, players: [],
    enemies: [], effects: listed };
  const parsed = parseServerMessage(JSON.stringify(snapshot));
  if (parsed) assert.deepEqual(parsed.effects.map(effect => effect.kind), ['acid', 'acidPool']);
});

test('the spit warning is an acid-green ring at the landing point that fills as it winds up', () => {
  const made = [];
  const vector = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; },
    setScalar(value) { this.x = this.y = this.z = value; } });
  class Object3D {
    constructor() { this.position = vector(); this.rotation = vector(); this.scale = vector(); this.visible = true; this.children = []; }
    add(...children) { this.children.push(...children); }
  }
  class Geometry { dispose() {} }
  const THREE = { Group: Object3D, RingGeometry: Geometry, CircleGeometry: Geometry, PlaneGeometry: Geometry,
    Mesh: class extends Object3D { constructor(geometry, material) { super(); this.material = material; } },
    MeshBasicMaterial: class { constructor(options) { Object.assign(this, options); made.push(this); } dispose() {} } };
  const scene = { children: [], add(object) { this.children.push(object); }, remove() {} };
  const casts = CastViews.standard(scene, THREE);
  const record = { id: 'b', type: 'boss', x: 0, y: 0, z: 0, state: 'alive',
    cast: { kind: 'spit', x: 0, z: 0, toX: 4, toZ: -12, radius: 3, progress: 0.5 } };
  casts.update([record]);
  const mark = scene.children[0];
  assert.equal(mark.visible, true);
  assert.deepEqual([mark.position.x, mark.position.z], [4, -12]);
  const [edge, fill] = mark.children;
  assert.equal(edge.scale.x, 3);
  assert.equal(fill.scale.x, 1.5);
  assert.equal(edge.material.color, '#b8f02a');
  record.cast = null;
  casts.update([record]);
  assert.equal(mark.visible, false);
});
