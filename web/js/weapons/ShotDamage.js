import { DamageInfo } from '../entities/DamageInfo.js';

/**
 * Strategy: how much a bullet hurts the zombie it hits. A fire mode asks it for the DamageInfo of each hit
 * instead of always using `shot.damage`, so a weapon can change the rule without the fire mode knowing.
 */
export class ShotDamage {
  constructor() {
    if (new.target === ShotDamage) throw new TypeError('ShotDamage is abstract');
  }

  /**
   * @param {{shot: {damage: number}, enemy: object, ownerId: string, hitPart: string, weaponId: string|null}} hit
   * @returns {DamageInfo}
   */
  infoFor(hit) {
    throw new Error('Implement ShotDamage.infoFor');
  }
}

/** The usual rule: the shot's own `damage`, then the session's damage rules (headshot) apply. */
export class FlatShotDamage extends ShotDamage {
  infoFor({ shot, enemy, ownerId, hitPart, weaponId }) {
    return new DamageInfo({ amount: shot.damage, sourceId: ownerId, targetId: enemy.id, hitPart, weaponId });
  }
}

/**
 * The sniper's rule (G97): the zombie decides how much a lethal hit takes (Enemy.lethalHitDamage: all its
 * health; the boss only a share of its maximum). The amount is `fixed`, so a headshot does not double it.
 */
export class LethalShotDamage extends ShotDamage {
  infoFor({ enemy, ownerId, hitPart, weaponId }) {
    return new DamageInfo({
      amount: enemy.lethalHitDamage(), sourceId: ownerId, targetId: enemy.id, hitPart, weaponId, fixed: true,
    });
  }
}
