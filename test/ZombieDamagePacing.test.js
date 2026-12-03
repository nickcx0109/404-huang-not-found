import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { ExampleWaveDirector } from '../web/js/game/WaveDirector.js';
import { EVENTS } from '../web/js/game/events.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Tank } from '../web/js/enemies/Tank.js';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';

const STEP = 0.05;

/**
 * A player standing still while `count` Walkers reach them and keep hitting.
 * Returns the game seconds from the first hit until the player goes down.
 */
function secondsToGoDown(count) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
  const ctx = new GameContext({ collision, events: new EventBus(), rng: () => 0.5,
    pathFinder: new PathFinder(collision, { clearance: 0.002 }),
    level: { spawns: { zombies: [{ x: 3, z: 3, r: 0 }] }, markers: [] } });
  const player = new CombatPlayer('player', { x: 0, y: 0, z: 0 }, ctx.events);
  ctx.players.push(player);
  const factory = new EnemyFactory(ctx).register('walker', Walker);
  const director = new ExampleWaveDirector({ type: 'walker', initialCount: count, maxCount: count });
  const session = new GameSession(ctx, { factory, director, breakSeconds: 0 });
  let firstHit = null;
  ctx.events.on(EVENTS.ENTITY_DAMAGED, ({ entity }) => {
    if (entity === player && firstHit === null) firstHit = ctx.time;
  });
  session.start();
  for (let step = 0; step < 60 / STEP && !player.downed; step++) session.update(STEP);
  const seconds = player.downed ? ctx.time - firstHit : Infinity;
  session.dispose();
  return seconds;
}

test('one Walker on a player who stands still takes at least 15 seconds to put them down', () => {
  const seconds = secondsToGoDown(1);
  assert.ok(seconds >= 15, `went down after ${seconds.toFixed(2)} s`);
  assert.ok(seconds < 30, `took ${seconds.toFixed(2)} s, zombies should still be a threat`);
});

test('three Walkers around a player put them down in about five to six seconds', () => {
  const seconds = secondsToGoDown(3);
  assert.ok(seconds >= 4.5, `went down after ${seconds.toFixed(2)} s, too little time to react`);
  assert.ok(seconds <= 6.5, `went down after ${seconds.toFixed(2)} s`);
});

test('a Tank hits three times as hard as a Walker but a player still survives five of its hits', () => {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -5, maxX: 5, minZ: -5, maxZ: 5 };
  const dependencies = { events: new EventBus(), pathFinder: new PathFinder(collision, { clearance: 0.002 }) };
  const walker = new Walker(dependencies);
  const tank = new Tank(dependencies);
  assert.equal(walker.attackDamage, 6);
  assert.equal(tank.attackDamage, walker.attackDamage * 3);
  assert.ok(tank.attackDamage * 5 < 100);
});
