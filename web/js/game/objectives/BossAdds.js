import { FreeSpots } from '../FreeSpots.js';

/**
 * The small zombies that join the boss fight in its second phase: every `addInterval` seconds up to
 * `addsPerWave` of them come from the level's zombie spawn areas. The cap is shared with the boss's own
 * summons: an arrival only tops the field up to `maxAdds` small zombies alive, counting every enemy on
 * the field except the boss (so after a big summon the trickle waits). The first arrival is due as soon
 * as it is asked for. Owned by BossObjective, which calls update() only while the boss is in phase 2.
 */
export class BossAdds {
  /** @param {ReturnType<import('./BossFightRules.js').bossFightRules>} rules */
  constructor(rules) {
    this.rules = rules;
    this._wait = 0;
    this._spot = { x: 0, y: 0, z: 0 };
  }

  /** Small zombies alive in the field: every active, living enemy except `boss`. */
  static aliveIn(ctx, boss = null) {
    let alive = 0;
    for (const enemy of ctx.enemies ?? []) if (enemy !== boss && enemy.active && enemy.damageable.alive) alive++;
    return alive;
  }

  /**
   * @param {number} dt  @param {import('../GameSession.js').GameSession} session
   * @param {object} [boss]  the boss, which does not count toward the cap
   */
  update(dt, session, boss = null) {
    this._wait = Math.max(0, this._wait - dt);
    if (this._wait > 1e-9) return;
    this._wait = this.rules.addInterval; // A full field skips this arrival; missed ones are not banked.
    const ctx = session.context;
    const count = Math.min(this.rules.addsPerWave, this.rules.maxAdds - BossAdds.aliveIn(ctx, boss));
    for (let index = 0; index < count; index++) {
      if (!BossAdds.freePoint(ctx, this._spot)) break;
      session.spawnEnemy(this.rules.addType, this._spot);
    }
  }

  /**
   * Writes into `result` a random point inside one of the level's zombie spawn areas where a zombie
   * fits (inside the bounds, not in a collider); false when the level has no areas or none fit.
   */
  static freePoint(ctx, result) {
    return FreeSpots.inSpawnArea(ctx, result);
  }

  /** Forgets the arrival clock (the zombies stay in the field; the session clears that). */
  clear() {
    this._wait = 0;
  }
}
