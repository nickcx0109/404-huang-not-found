import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';
import { MeleeTargets } from './MeleeTargets.js';

/** Melee fire-mode base. Subclasses choose which of the bodies in the shared arc to strike. */
export class MeleeSwing {
  constructor() {
    this.targets = new MeleeTargets();
  }

  fire(shot, ctx, ownerId, weaponId = null) {
    const candidates = this.targets.hits(shot, ctx, ownerId);
    let closest = null;
    for (const { target, distance } of this.select(candidates)) {
      if (!target.damageable.alive) continue;
      ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
        amount: shot.damage, sourceId: ownerId, targetId: target.id, kind: 'melee', weaponId,
      }));
      if (!closest || distance < closest.distance) closest = { targetId: target.id, hitPart: 'body', distance };
    }
    return closest;
  }

  *select(candidates) {
    let closest = null;
    for (const candidate of candidates) {
      if (!closest || candidate.distance < closest.distance) closest = candidate;
    }
    if (closest) yield closest;
  }
}
