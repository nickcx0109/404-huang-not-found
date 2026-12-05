/** Random points tried per small zombie before giving up on it for this arrival. */
const ATTEMPTS = 32;

/**
 * The small zombies that join the boss fight in its second phase: every `addInterval` seconds up to
 * `addsPerWave` of them come from the level's zombie spawn areas, never more than `maxAdds` alive at
 * once. The first arrival is due as soon as it is asked for. Owned by BossObjective, which calls
 * update() only while the boss is in phase 2.
 */
export class BossAdds {
  /** @param {ReturnType<import('./BossFightRules.js').bossFightRules>} rules */
  constructor(rules) {
    this.rules = rules;
    /** The small zombies this fight brought in that may still be alive. */
    this.spawned = new Set();
    this._wait = 0;
    this._spot = { x: 0, y: 0, z: 0 };
  }

  /** Small zombies of this fight still alive in the field. */
  aliveIn(ctx) {
    for (const enemy of this.spawned) {
      if (!enemy.active || !enemy.damageable.alive || !ctx.enemies.includes(enemy)) this.spawned.delete(enemy);
    }
    return this.spawned.size;
  }

  /** @param {number} dt  @param {import('../GameSession.js').GameSession} session */
  update(dt, session) {
    this._wait = Math.max(0, this._wait - dt);
    if (this._wait > 1e-9) return;
    this._wait = this.rules.addInterval; // A full field skips this arrival; missed ones are not banked.
    const ctx = session.context;
    const count = Math.min(this.rules.addsPerWave, this.rules.maxAdds - this.aliveIn(ctx));
    for (let index = 0; index < count; index++) {
      if (!BossAdds.freePoint(ctx, this._spot)) break;
      this.spawned.add(session.spawnEnemy(this.rules.addType, this._spot));
    }
  }

  /**
   * Writes into `result` a random point inside one of the level's zombie spawn areas where a zombie
   * fits (inside the bounds, not in a collider); false when the level has no areas or none fit.
   */
  static freePoint(ctx, result) {
    const areas = ctx.level.spawns.zombies;
    if (areas.length === 0) return false;
    const radius = ctx.pathFinder.radius;
    const bounds = ctx.collision.bounds;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const area = areas[Math.floor(ctx.rng() * areas.length)];
      const angle = ctx.rng() * Math.PI * 2;
      const offset = Math.sqrt(ctx.rng()) * area.r;
      const x = area.x + Math.cos(angle) * offset;
      const z = area.z + Math.sin(angle) * offset;
      if (x - radius < bounds.minX || x + radius > bounds.maxX ||
          z - radius < bounds.minZ || z + radius > bounds.maxZ ||
          ctx.collision.hit(x, z, radius, 0, ctx.pathFinder.height)) continue;
      result.x = x;
      result.y = 0;
      result.z = z;
      return true;
    }
    return false;
  }

  /** Forgets the zombies it brought (they stay in the field; the session clears that). */
  clear() {
    this.spawned.clear();
    this._wait = 0;
  }
}
