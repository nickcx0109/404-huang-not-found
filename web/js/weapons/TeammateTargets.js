import { Aabb } from '../CollisionWorld.js';
import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';
import { PLAYER_BODY } from '../player/PlayerBody.js';

/** Players, including AI seats, share this eligibility check for direct hits. */
export function* standingTeammates(players, ownerId) {
  for (const player of players ?? []) {
    if (player.id !== ownerId && player.damageable?.alive && !player.downed) yield player;
  }
}

/** Standing player bodies stop a bullet through the same registry as other solid shot targets. */
export class TeammateTargets {
  constructor(players) {
    this.players = players;
    this._box = new Aabb(0, 0, 0, 0, 0, 0);
  }

  nearestShot(origin, direction, range, shooterId) {
    let best = null;
    let distance = range;
    for (const player of standingTeammates(this.players, shooterId)) {
      const { x, y = 0, z } = player.position;
      const { radius, height } = player.body ?? PLAYER_BODY;
      const box = this._box;
      box.minX = x - radius;
      box.maxX = x + radius;
      box.minY = y;
      box.maxY = y + height;
      box.minZ = z - radius;
      box.maxZ = z + radius;
      const hit = box.rayDistance(origin, direction, distance);
      if (hit < distance) {
        best = player;
        distance = hit;
      }
    }
    if (!best) return null;
    const targetId = best.id;
    return {
      distance, targetId, hitPart: 'body',
      shoot(ownerId, ctx, shot, weaponId) {
        // Use the gun's nominal body damage, including for sniper rounds with lethal enemy damage.
        ctx.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
          amount: shot.damage, sourceId: ownerId, targetId, weaponId,
        }));
      },
    };
  }
}
