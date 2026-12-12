/**
 * Remembers whether the final boss has come up in this run, for the music (the boss track plays from
 * then on, even after it falls). It looks at the enemies the page already has, so single player
 * (the session's enemies) and online (the server's stand-ins) need nothing else: the boss is the
 * living enemy of the boss type. Pure: no DOM, no sound.
 */
export class BossSighting {
  /**
   * @param {() => Iterable<{type?: string, damageable?: {alive: boolean}}>} enemies  the enemies now in the level
   * @param {{type?: string}} [options]  type: the boss's enemy type (BossObjective.BOSS_TYPE)
   */
  constructor(enemies, { type = 'boss' } = {}) {
    this.enemies = enemies;
    this.type = type;
    this.seen = false;
  }

  /** True from the first look that finds the boss alive; looks again only until then. */
  look() {
    if (!this.seen) this.seen = this.#present();
    return this.seen;
  }

  #present() {
    for (const enemy of this.enemies() ?? []) {
      if (enemy?.type === this.type && enemy.damageable?.alive !== false) return true;
    }
    return false;
  }
}
