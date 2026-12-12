import { PLAYER_BODY } from '../player/PlayerBody.js';
import { standingTeammates } from './TeammateTargets.js';

/** Shared melee reach, arc and wall tests for swings and sweeps. */
export class MeleeTargets {
  constructor() {
    this._ray = { x: 0, y: 0, z: 0 };
  }

  *hits(shot, ctx, ownerId) {
    yield* this._hits(shot, ctx, ctx.enemies);
    yield* this._hits(shot, ctx, standingTeammates(ctx.players, ownerId));
  }

  teammateInArc(shot, ctx, ownerId) {
    return !this._hits(shot, ctx, standingTeammates(ctx.players, ownerId)).next().done;
  }

  *_hits(shot, ctx, bodies) {
    const { origin, direction } = ctx.aim;
    const facing = Math.hypot(direction.x, direction.z);
    if (facing < 1e-6) return;
    const fx = direction.x / facing;
    const fz = direction.z / facing;
    const ray = this._ray;
    for (const target of bodies) {
      if (!target.damageable.alive) continue;
      const radius = target.radius ?? target.body?.radius ?? PLAYER_BODY.radius;
      const position = target.controller ?? target.position;
      const dx = position.x - origin.x;
      const dz = position.z - origin.z;
      const centre = Math.hypot(dx, dz);
      const reach = centre - radius;
      if (reach > shot.range) continue;
      // Standing inside the target's radius counts as in front, whatever the angle.
      if (centre > radius && (dx * fx + dz * fz) / centre < shot.minDot) continue;
      if (reach > 0) {
        ray.x = dx / centre;
        ray.z = dz / centre;
        if (ctx.collision.raycast(origin, ray, reach) < reach) continue;
      }
      yield { target, distance: Math.max(0, reach) };
    }
  }
}
