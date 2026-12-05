/**
 * A group of zombies standing still until something stirs them: a player comes within `wakeDistance` of any one
 * of them, or one of them is hurt. Then the whole group is awake at once and chases as usual (an awake post
 * never goes back to sleep). The members share one post, so the first to notice rouses the rest.
 * Pure numbers and the zombie's position: no Three.js, no DOM.
 */
export class GuardPost {
  /** @param {number} wakeDistance  metres from any member within which a living player wakes the group */
  constructor(wakeDistance) {
    if (!Number.isFinite(wakeDistance) || wakeDistance <= 0) throw new RangeError('GuardPost wakeDistance must be positive');
    this.wakeDistance = wakeDistance;
    this.awake = false;
  }

  /** True while this zombie should keep standing (Enemy.update then skips its brain). */
  holds(enemy, ctx) {
    if (this.awake) return false;
    const body = enemy.damageable;
    if (body.health < body.maxHealth) return this.rouse();
    const limit = this.wakeDistance * this.wakeDistance;
    for (const player of ctx.players) {
      if (!player.damageable.alive) continue;
      const dx = player.position.x - enemy.position.x;
      const dz = player.position.z - enemy.position.z;
      if (dx * dx + dz * dz <= limit) return this.rouse();
    }
    return true;
  }

  /** Wakes the whole group; returns false (the zombie no longer holds) so `holds` can `return this.rouse()`. */
  rouse() {
    this.awake = true;
    return false;
  }
}
