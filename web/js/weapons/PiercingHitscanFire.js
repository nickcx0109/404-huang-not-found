import { EVENTS } from '../game/events.js';
import { FlatShotDamage, ShotDamage } from './ShotDamage.js';

/**
 * A hitscan shot that goes through zombies: every living zombie the ray touches before the first wall
 * is hit, nearest first, up to `maxTargets` of them. A target in ctx.shotTargets (teammate or barrel) stops the
 * bullet the way it does for HitscanFire: it is shot when the ray reaches it before the cap is used up,
 * and nothing behind it is hit. Each zombie gets its own DAMAGE_REQUESTED with head or body decided at
 * that zombie's hit point.
 *
 * Returns what HitscanFire returns (the nearest hit, or null for a miss) with one more field: `hits`,
 * every hit in order of distance, each `{targetId, hitPart, distance}`.
 *
 * `damage` (a ShotDamage strategy) turns each hit into its DamageInfo: FlatShotDamage (the shot's own
 * damage) by default, LethalShotDamage for the sniper.
 */
export class PiercingHitscanFire {
  /** @param {{maxTargets?: number, damage?: ShotDamage}} [options] */
  constructor({ maxTargets = 10, damage = new FlatShotDamage() } = {}) {
    if (!Number.isInteger(maxTargets) || maxTargets <= 0) throw new TypeError('maxTargets must be a positive integer');
    if (!(damage instanceof ShotDamage)) throw new TypeError('damage must be a ShotDamage');
    this.maxTargets = maxTargets;
    this.damage = damage;
  }

  fire(shot, ctx, ownerId, weaponId = null) {
    const { origin, direction } = ctx.aim;
    const reach = Math.min(shot.range, ctx.collision.raycast(origin, direction, shot.range));
    const thing = ctx.shotTargets?.nearest(origin, direction, reach, ownerId) ?? null;
    const stop = thing && thing.distance < reach ? thing.distance : reach;
    const struck = [];
    for (const enemy of ctx.enemies) {
      if (!enemy.damageable.alive) continue;
      const distance = enemy.hitVolume.rayDistance(origin, direction, shot.range);
      if (distance < stop) struck.push({ enemy, distance });
    }
    struck.sort((a, b) => a.distance - b.distance);
    if (struck.length > this.maxTargets) struck.length = this.maxTargets;

    const hits = [];
    for (const { enemy, distance } of struck) {
      const hitPart = origin.y + direction.y * distance >= enemy.position.y + enemy.headHeight ? 'head' : 'body';
      ctx.events.emit(EVENTS.DAMAGE_REQUESTED, this.damage.infoFor({ shot, enemy, ownerId, hitPart, weaponId }));
      hits.push({ targetId: enemy.id, hitPart, distance });
    }
    if (thing && thing.distance < reach && struck.length < this.maxTargets) {
      thing.shoot(ownerId, ctx, shot, weaponId);
      hits.push({ targetId: thing.targetId, hitPart: thing.hitPart ?? 'object', distance: thing.distance });
    }
    if (hits.length === 0) return null;
    return { ...hits[0], hits };
  }
}
