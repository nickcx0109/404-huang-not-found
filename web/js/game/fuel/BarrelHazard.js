/**
 * What a bot may know about one fuel barrel that a bullet can set off (G72): where its blast is centred, how
 * far it reaches, and the game's own hit test for a bullet (FuelBarrelTargets#shotDistance, the one a real
 * shot uses). A live view of the barrel, so it follows a carrier; one object per barrel, reused.
 */
export class BarrelHazard {
  /** @param {import('./FuelBarrelTargets.js').FuelBarrelTargets} targets  @param {import('./FuelBarrel.js').FuelBarrel} barrel */
  constructor(targets, barrel) {
    this.targets = targets;
    this.barrel = barrel;
  }

  get id() { return this.barrel.id; }

  get x() { return this.barrel.position.x; }

  get z() { return this.barrel.position.z; }

  /** The radius the blast reaches (measured to the edge of a body, as AreaDamage does). */
  get blastRadius() { return this.targets.field.rules.blastRadius; }

  /** Distance along the ray at which a bullet from `origin` going `direction` hits this barrel, or Infinity. */
  hit(origin, direction, range, shooterId = null) {
    return this.targets.shotDistance(this.barrel, origin, direction, range, shooterId);
  }
}
