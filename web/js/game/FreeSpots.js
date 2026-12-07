/** Random points tried per zombie before giving up on it. */
const ATTEMPTS = 32;

/**
 * Finding a free point for a zombie that is brought into the field by the game rather than a wave director:
 * inside the level's bounds and in no collider, for the walking column of the level's path finder.
 * Pure logic on the game context (`collision`, `pathFinder`, `level`, `rng`); no DOM.
 */
export class FreeSpots {
  /** Whether a zombie's walking column fits standing at (x, z). */
  static fits(ctx, x, z) {
    const radius = ctx.pathFinder.radius;
    const bounds = ctx.collision.bounds;
    if (bounds && (x - radius < bounds.minX || x + radius > bounds.maxX || z - radius < bounds.minZ || z + radius > bounds.maxZ)) {
      return false;
    }
    return !ctx.collision.hit(x, z, radius, 0, ctx.pathFinder.height);
  }

  /**
   * Writes into `result` a random free point inside one of the level's zombie spawn areas;
   * false when the level has no areas or none fit.
   */
  static inSpawnArea(ctx, result) {
    const areas = ctx.level?.spawns?.zombies ?? [];
    if (areas.length === 0) return false;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const area = areas[Math.floor(ctx.rng() * areas.length)];
      const angle = ctx.rng() * Math.PI * 2;
      const offset = Math.sqrt(ctx.rng()) * area.r;
      const x = area.x + Math.cos(angle) * offset;
      const z = area.z + Math.sin(angle) * offset;
      if (!FreeSpots.fits(ctx, x, z)) continue;
      return FreeSpots._write(result, x, z);
    }
    return false;
  }

  /**
   * Writes into `result` a random free point on the ring `min`..`max` metres around (x, z) that `clear` accepts
   * (for example far enough from every player); false when none fit.
   * @param {(x: number, z: number) => boolean} [clear]  true when the point is far enough from what must not be crowded
   */
  static onRing(ctx, x, z, min, max, result, clear = () => true) {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const angle = ctx.rng() * Math.PI * 2;
      const distance = min + ctx.rng() * (max - min);
      const px = x + Math.cos(angle) * distance;
      const pz = z + Math.sin(angle) * distance;
      if (!FreeSpots.fits(ctx, px, pz) || !clear(px, pz)) continue;
      return FreeSpots._write(result, px, pz);
    }
    return false;
  }

  static _write(result, x, z) {
    result.x = x;
    result.y = 0;
    result.z = z;
    return true;
  }
}
