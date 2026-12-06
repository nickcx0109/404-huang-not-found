import { EventBus } from '../../web/js/core/EventBus.js';
import { CollisionWorld, Aabb } from '../../web/js/CollisionWorld.js';
import { PathFinder } from '../../web/js/PathFinder.js';
import { GameContext } from '../../web/js/game/GameContext.js';
import { GameSession } from '../../web/js/game/GameSession.js';
import { EnemyFactory } from '../../web/js/enemies/EnemyFactory.js';
import { Pouncer } from '../../web/js/enemies/Pouncer.js';
import { CombatPlayer } from '../../web/js/player/CombatPlayer.js';
import { DamageInfo } from '../../web/js/entities/DamageInfo.js';

export const STEP = 0.05;

/**
 * A small open arena with a running GameSession (no director spawns), `players` standing where the options say,
 * and a factory that knows the Pouncer. Tests place a Pouncer with `spawn` and move time with `run`.
 */
export function pouncerWorld({ players = [{ id: 'p1', x: 0, z: 0 }], walls = [] } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -30, maxZ: 30 };
  for (const [minX, minZ, maxX, maxZ] of walls) collision.add(new Aabb(minX, 0, minZ, maxX, 3, maxZ));
  const ctx = new GameContext({ collision, events: new EventBus(), rng: () => 0.5,
    pathFinder: new PathFinder(collision, { clearance: 0.002 }),
    level: { spawns: { zombies: [{ x: 5, z: 5, r: 0 }] }, markers: [] } });
  const seats = players.map(({ id, x, z }) => {
    const player = new CombatPlayer(id, { x, y: 0, z }, ctx.events);
    ctx.players.push(player);
    return player;
  });
  const factory = new EnemyFactory(ctx).register('pouncer', Pouncer);
  const session = new GameSession(ctx, { factory, breakSeconds: 0, director: {
    remaining: 1, openEnded: true, start() {}, update() {}, nextSpawn() { return false; },
  } });
  session.start();
  session.update(STEP);
  const world = {
    ctx, session, factory, players: seats, player: seats[0],
    spawn(x, z) {
      const pouncer = session.spawnEnemy('pouncer', { x, z });
      pouncer.nextLeapAt = 0;
      return pouncer;
    },
    run(seconds) {
      for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += STEP) session.update(STEP);
    },
    /** Steps until `done()` is true or `limit` seconds pass; returns the seconds it took, or null. */
    until(done, limit = 10) {
      for (let elapsed = 0; elapsed < limit; elapsed += STEP) {
        if (done()) return elapsed;
        session.update(STEP);
      }
      return done() ? limit : null;
    },
    hurt(enemy, amount, sourceId = world.player.id) {
      ctx.events.emit('entity.damage-requested', new DamageInfo({ amount, sourceId, targetId: enemy.id }));
    },
  };
  return world;
}
