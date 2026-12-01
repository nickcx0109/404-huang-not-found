import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { PathBudget } from '../web/js/game/PathBudget.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';

function world(boxes = []) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
  for (const box of boxes) collision.add(box);
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision, { clearance: 0.002 }), events: new EventBus() });
  const player = { id: 'p1', position: { x: 0, y: 0, z: 0 }, body: { radius: 0.35 }, damageable: { alive: true } };
  ctx.players.push(player);
  return ctx;
}

test('PathBudget allows everything until it is given a limit, then only that many per step', () => {
  const free = new PathBudget();
  for (let index = 0; index < 1000; index++) assert.equal(free.take(), true);
  const budget = new PathBudget(2);
  budget.refill();
  assert.deepEqual([budget.take(), budget.take(), budget.take()], [true, true, false]);
  assert.equal(budget.refused, 1);
  budget.refill();
  assert.equal(budget.take(), true, 'a new step has a new allowance');
  assert.throws(() => new PathBudget(0), RangeError);
});

test('lineFree is true across open ground and false through a wall', () => {
  const ctx = world([new Aabb(-1, 0, -10, 1, 3, -9)]);
  assert.equal(ctx.pathFinder.lineFree(-20, 0, 20, 0), true);
  assert.equal(ctx.pathFinder.lineFree(0, 0, 0, -20), false, 'the box is in the way');
  assert.equal(ctx.pathFinder.lineFree(5, 0, 5, -20), true, 'beside it');
  assert.equal(ctx.pathFinder.lineFree(0, 0, 0, 0), true);
  assert.equal(ctx.pathFinder.lineFree(0, 0, 0, -80), false, 'out of the level');
});

test('warm works out every cell once, so a later search touches none that is unknown', () => {
  const ctx = world([new Aabb(5, 0, 5, 8, 3, 8)]);
  ctx.pathFinder.warm();
  let asked = 0;
  const hit = ctx.collision.hit.bind(ctx.collision);
  ctx.collision.hit = (...args) => { asked++; return hit(...args); };
  assert.ok(ctx.pathFinder.findPath(-30, -30, 30, 30));
  assert.equal(asked, 0);
});

test('a zombie with a clear line walks straight at the player and does not search; a blocked one searches', () => {
  const open = world();
  let searches = 0;
  const count = ctx => {
    const find = ctx.pathFinder.findPathInto.bind(ctx.pathFinder);
    ctx.pathFinder.findPathInto = (...args) => { searches++; return find(...args); };
  };
  count(open);
  const clear = new EnemyFactory(open).register('walker', Walker).create('walker', { x: 0, z: -30 });
  open.enemies.push(clear);
  for (let tick = 0; tick < 30; tick++) { open.time += 1 / 30; clear.update(1 / 30, open); }
  assert.equal(searches, 0, 'no search needed in the open');
  assert.ok(clear.position.z > -30 + 3, 'it walked toward the player: ' + clear.position.z);

  const walled = world([new Aabb(-20, 0, -16, 20, 3, -15)]);
  count(walled);
  const blocked = new EnemyFactory(walled).register('walker', Walker).create('walker', { x: 0, z: -30 });
  walled.enemies.push(blocked);
  walled.time += 1 / 30;
  blocked.update(1 / 30, walled);
  assert.equal(searches, 1, 'the wall in between needs a real route');
});

test('zombies refused a search by the budget keep walking and ask again on the next step', () => {
  const ctx = world([new Aabb(-30, 0, -16, 30, 3, -15)]);
  ctx.pathBudget.perStep = 1;
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const first = factory.create('walker', { x: -5, z: -30 });
  const second = factory.create('walker', { x: 5, z: -30 });
  ctx.enemies.push(first, second);
  ctx.pathBudget.refill();
  first.update(1 / 30, ctx);
  second.update(1 / 30, ctx);
  assert.ok(first.route.length > 0, 'the first got its route');
  assert.equal(second.route.length, 0, 'the second had to wait');
  assert.equal(second.nextPathAt, 0, 'and is still due');
  ctx.pathBudget.refill();
  second.update(1 / 30, ctx);
  assert.ok(second.route.length > 0, 'it got one the next step');
});
