import { MeleeSwing } from './MeleeSwing.js';
import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';

/**
 * Fire-mode Strategy for a wide swing. Targets must be in range and arc with no wall in the way.
 * A capped sweep selects the nearest targets; by default there is no limit.
 * Returns a summary of the closest hit (or null) so the crosshair shows a hit like any other weapon.
 */
export class MeleeSweep extends MeleeSwing {
  constructor(maxTargets = Infinity) {
    super();
    this.maxTargets = maxTargets;
  }

  fire(shot, ctx, ownerId, weaponId = null) {
    const candidates = this._targets(shot, ctx);
    const targets = this.maxTargets === Infinity ? candidates
      : [...candidates].sort((a, b) => a.distance - b.distance).slice(0, this.maxTargets);
    let closest = null;
    for (const { enemy, distance } of targets) {
      if (!enemy.damageable.alive) continue;
      ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
        amount: shot.damage, sourceId: ownerId, targetId: enemy.id, hitPart: 'body', kind: 'melee', weaponId,
      }));
      if (!closest || distance < closest.distance) closest = { targetId: enemy.id, hitPart: 'body', distance };
    }
    return closest;
  }

  *_targets(shot, ctx) {
    const { origin, direction } = ctx.aim;
    const facing = Math.hypot(direction.x, direction.z);
    if (facing < 1e-6) return;
    const fx = direction.x / facing;
    const fz = direction.z / facing;
    for (const enemy of ctx.enemies) {
      if (!enemy.damageable.alive) continue;
      const dx = enemy.position.x - origin.x;
      const dz = enemy.position.z - origin.z;
      const centre = Math.hypot(dx, dz);
      const reach = centre - enemy.radius;
      if (reach > shot.range) continue;
      if (centre > enemy.radius && (dx * fx + dz * fz) / centre < shot.minDot) continue;
      if (centre > 1e-6 && this._blocked(ctx, origin, dx, dz, centre, reach)) continue;
      yield { enemy, distance: Math.max(0, reach) };
    }
  }
}
