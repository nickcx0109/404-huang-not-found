import { Aabb } from '../../CollisionWorld.js';

/**
 * Lets bullets hit the fuel barrels of a FuelField (a ShotTargets provider). A barrel on the ground
 * is a post of its own; one on someone's back is a smaller box at their position. Anyone's bullet
 * sets a barrel off, a teammate's included (a barrel is a thing in the world, not a player, so the
 * no-friendly-fire rule for bullets does not cover it; the blast then hurts whoever stands near),
 * except the carrier's own: a barrel on your own back is behind you and your shots start inside it.
 * A bullet stops at the first barrel it reaches, so a shotgun's pellets blow up each barrel once:
 * the next pellet finds it destroyed.
 * Zombies hitting the carrier do not come through here; they do not set anything off.
 */
export class FuelBarrelTargets {
  /** @param {import('./FuelField.js').FuelField} field */
  constructor(field) {
    this.field = field;
    this._box = new Aabb(0, 0, 0, 0, 0, 0);
  }

  nearestShot(origin, direction, range, shooterId = null) {
    const { shotRadius, shotHeight, backLow, backHigh } = this.field.rules;
    let best = null;
    let bestDistance = range;
    for (const barrel of this.field.barrels) {
      if (barrel.spent || (barrel.carried && barrel.carrierId === shooterId)) continue;
      const box = this._box;
      box.minX = barrel.position.x - shotRadius;
      box.maxX = barrel.position.x + shotRadius;
      box.minZ = barrel.position.z - shotRadius;
      box.maxZ = barrel.position.z + shotRadius;
      box.minY = barrel.carried ? backLow : 0;
      box.maxY = barrel.carried ? backHigh : shotHeight;
      const distance = box.rayDistance(origin, direction, bestDistance);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = barrel;
      }
    }
    if (!best) return null;
    const field = this.field;
    const barrel = best;
    return { distance: bestDistance, targetId: barrel.id, shoot: (ownerId, ctx) => field.shoot(barrel, ownerId, ctx) };
  }
}
