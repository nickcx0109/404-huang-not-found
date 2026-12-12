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
      const hit = this._bodyBox(player).rayDistance(origin, direction, distance);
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

  /** Conservative spread check: enclose all pellet directions without drawing from the weapon's RNG. */
  blocks(shot, ctx, shooterId, spread = 0) {
    const { origin, direction } = ctx.aim;
    if (spread === 0) {
      const reach = Math.min(shot.range, ctx.collision.raycast(origin, direction, shot.range));
      return this.nearestShot(origin, direction, reach, shooterId) !== null;
    }
    for (const player of standingTeammates(this.players, shooterId)) {
      const box = this._bodyBox(player);
      const farX = (direction.x >= 0 ? box.maxX : box.minX) - origin.x;
      const farY = (direction.y >= 0 ? box.maxY : box.minY) - origin.y;
      const farZ = (direction.z >= 0 ? box.maxZ : box.minZ) - origin.z;
      const depth = direction.x * farX + direction.y * farY + direction.z * farZ;
      if (depth < 0) continue;
      // At this depth the cone is widest across the body. Pad its box by that much on every axis.
      const pad = Math.min(depth, shot.range) * spread;
      box.minX -= pad;
      box.maxX += pad;
      box.minY -= pad;
      box.maxY += pad;
      box.minZ -= pad;
      box.maxZ += pad;
      if (box.rayDistance(origin, direction, shot.range) < shot.range) return true;
    }
    return false;
  }

  _bodyBox(player) {
    const { x, y = 0, z } = player.controller ?? player.position;
    const { radius, height } = player.body ?? PLAYER_BODY;
    const box = this._box;
    box.minX = x - radius;
    box.maxX = x + radius;
    box.minY = y;
    box.maxY = y + height;
    box.minZ = z - radius;
    box.maxZ = z + radius;
    return box;
  }
}
