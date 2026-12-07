import test from 'node:test';
import assert from 'node:assert/strict';
import { Brain } from '../web/js/enemies/Brain.js';
import { STATUS } from '../web/js/enemies/behaviour/Nodes.js';
import { BossBrain } from '../web/js/enemies/boss/BossBrain.js';
import { BossMove } from '../web/js/enemies/boss/BossMove.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';

const DT = 1 / 30;

const player = (id, x, z, { alive = true, downed = false } = {}) =>
  ({ id, position: { x, y: 0, z }, body: { radius: 0.35 }, downed, damageable: { alive } });

function boss() {
  return {
    id: 'boss', position: { x: 0, y: 0, z: 0 }, radius: 0.35, height: 1.8, hitRadius: 0.77, cooldownScale: 1,
    moved: [],
    moveToward(target) { this.moved.push(target.id); },
  };
}

/** A move that is in reach of targets whose id is listed, and records what happened to it. */
class Probe extends BossMove {
  constructor(kind, inReach, { windup = 0.2, recover = 0.1, cooldown = 1, warn = false } = {}) {
    super({ kind, windup, recover, cooldown });
    this.inReach = inReach;
    this.warn = warn;
    this.log = [];
  }
  reaches(actor, target) { return this.inReach.includes(target.id); }
  aim(actor, target) { this.log.push('aim:' + target.id); }
  strike() { this.log.push('strike'); }
  telegraph(actor, out) {
    if (!this.warn || !this.windingUp) return null;
    out.kind = this.kind;
    out.progress = this.progress;
    return out;
  }
}

function tick(brain, actor, players, ctx) {
  ctx.time += DT;
  return brain.update(actor, DT, { ...ctx, players, time: ctx.time });
}

test('BossBrain is a Brain and only takes boss moves', () => {
  assert.ok(new BossBrain([]) instanceof Brain);
  assert.throws(() => new BossBrain(), TypeError);
  assert.throws(() => new BossBrain([{ canStart() { return true; } }]), TypeError);
});

test('BossBrain chases the nearest standing player and ignores downed or dead ones', () => {
  const brain = new BossBrain([]);
  const actor = boss();
  const ctx = { time: 0 };
  const near = player('near', 1, 1);
  const far = player('far', 6, 0);
  const middle = player('middle', 0, -3);
  tick(brain, actor, [far, middle, near], ctx);
  assert.equal(actor.chaseTarget, near);
  near.downed = true;
  tick(brain, actor, [far, middle, near], ctx);
  assert.equal(actor.chaseTarget, middle);
  middle.damageable.alive = false;
  tick(brain, actor, [far, middle, near], ctx);
  assert.equal(actor.chaseTarget, far);
  assert.deepEqual(actor.moved, ['near', 'middle', 'far']);
  far.downed = true;
  assert.equal(tick(brain, actor, [far, middle, near], ctx), STATUS.FAILURE);
  assert.equal(actor.chaseTarget, null);
  assert.equal(actor.moved.length, 3, 'nobody to walk to');
});

test('BossBrain starts the first ready move in priority order and stands still until it ends', () => {
  const first = new Probe('first', ['far']);
  const second = new Probe('second', ['near']);
  const brain = new BossBrain([first, second]);
  const actor = boss();
  const ctx = { time: 0 };
  const near = player('near', 2, 0);
  assert.equal(tick(brain, actor, [near], ctx), STATUS.RUNNING);
  assert.equal(brain.current, second);
  assert.deepEqual(second.log, ['aim:near']);
  assert.deepEqual(actor.moved, [], 'no walking on the tick a move starts');
  while (brain.current) tick(brain, actor, [near], ctx);
  assert.deepEqual(second.log, ['aim:near', 'strike']);
  assert.deepEqual(actor.moved, [], 'no walking during wind-up, strike or recovery');
  // cooling down now: it walks instead
  tick(brain, actor, [near], ctx);
  assert.equal(brain.current, null);
  assert.deepEqual(actor.moved, ['near']);
  // both in reach: the first in the list wins
  ctx.time += 5;
  first.inReach.push('near');
  tick(brain, actor, [near], ctx);
  assert.equal(brain.current, first);
});

test("BossBrain keeps the move going even if its target goes down, and shows only a winding-up move's warning", () => {
  const slam = new Probe('slam', ['near'], { warn: true });
  const brain = new BossBrain([slam]);
  const actor = boss();
  const ctx = { time: 0 };
  const near = player('near', 1, 0);
  const out = {};
  assert.equal(brain.telegraph(actor, out), null);
  tick(brain, actor, [near], ctx);
  assert.equal(brain.telegraph(actor, out), out);
  assert.equal(out.kind, 'slam');
  near.downed = true;
  while (slam.windingUp) tick(brain, actor, [near], ctx);
  assert.deepEqual(slam.log, ['aim:near', 'strike']);
  assert.equal(brain.telegraph(actor, out), null, 'recovering: no warning');
  brain.reset();
  assert.equal(brain.current, null);
  assert.equal(slam.busy, false);
  assert.equal(slam.readyAt, -Infinity);
});

test('BossBrain stops walking where its body meets the player, instead of walking into them', () => {
  const brain = new BossBrain([]);
  const actor = boss();
  const ctx = { time: 0, collision: new CollisionWorld() };
  const target = player('p', 1.2, 0);
  tick(brain, actor, [target], ctx);
  assert.deepEqual(actor.moved, ['p'], 'still a step away: 1.2 m apart, bodies meet at 0.77 + 0.35');
  target.position.x = 1.1;
  assert.equal(tick(brain, actor, [target], ctx), STATUS.RUNNING);
  assert.equal(actor.chaseTarget, target, 'it still faces and chases them');
  assert.deepEqual(actor.moved, ['p'], 'touching: no more walking');
  assert.equal(BossBrain.touching({ radius: 0.35 }, {}), 0.35, 'a body without hitRadius or a target without a body');
});

test('BossBrain keeps finding its way when its body meets the player across a wall', () => {
  const brain = new BossBrain([]);
  const actor = boss();
  const ctx = { time: 0, collision: new CollisionWorld() };
  ctx.collision.add(new Aabb(0.5, 0, -2, 0.6, 3, 2));
  const target = player('p', 1.1, 0);
  tick(brain, actor, [target], ctx);
  assert.deepEqual(actor.moved, ['p'], 'a wall in between: it walks round');
});
