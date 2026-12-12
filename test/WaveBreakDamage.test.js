import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { ExampleWaveDirector } from '../web/js/game/WaveDirector.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { EVENTS } from '../web/js/game/events.js';

function inBreak() {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const events = new EventBus();
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events, rng: () => 0.5,
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 1 }] }, markers: [] } });
  const thrower = new CombatPlayer('a', { x: 0, z: 0 }, events);
  const mate = new CombatPlayer('b', { x: 1, z: 0 }, events);
  ctx.players.push(thrower, mate);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const director = new ExampleWaveDirector({ type: 'walker', initialCount: 1, maxCount: 2 });
  const session = new GameSession(ctx, { factory, director, breakSeconds: 5 });
  session.start();
  session.update(0.05);
  const first = ctx.enemies[0];
  const kill = new DamageInfo({ amount: 999, sourceId: 'a', targetId: first.id });
  session.resolveDamage(kill);
  events.emit(EVENTS.ENTITY_DIED, { entity: first, info: kill });
  session.update(0.05);
  assert.equal(session.state, 'wave-break');
  return { ctx, events, session, factory };
}

// A grenade thrown (or a fire still burning) in the pause between waves works as it does during a wave.
test('area damage in a wave break still hurts teammates and any zombie on the field', () => {
  const { session, factory, ctx } = inBreak();
  const blast = targetId => new DamageInfo({ amount: 30, sourceId: 'a', targetId, kind: 'explosion', friendlyFire: true });
  assert.equal(session.resolveDamage(blast('b')), 15, 'the teammate in the blast takes half damage');
  const straggler = factory.create('walker', { x: 2, z: 0 });
  ctx.enemies.push(straggler);
  assert.equal(session.resolveDamage(blast(straggler.id)), 30, 'a zombie in the blast is hurt');
  session.dispose();
});

test('a zombie killed in a wave break counts as a kill', () => {
  const { session, factory, ctx, events } = inBreak();
  const before = session.kills;
  const straggler = factory.create('walker', { x: 2, z: 0 });
  ctx.enemies.push(straggler);
  const info = new DamageInfo({ amount: 999, sourceId: 'a', targetId: straggler.id, kind: 'explosion', friendlyFire: true });
  session.resolveDamage(info);
  events.emit(EVENTS.ENTITY_DIED, { entity: straggler, info });
  assert.equal(session.kills, before + 1);
  session.dispose();
});
