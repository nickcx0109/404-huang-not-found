/**
 * Whether it is safe to shoot a zombie that blows up (G71). In this game an Exploder only goes off after
 * its fuse is lit (it claws someone, 0.7 s of fuse, then the blast); killing it while the fuse is not lit
 * is harmless, and killing it while it burns sets the blast off at once, on the spot, where it would have
 * gone off within 0.7 s anyway. So:
 *
 * - an unlit zombie is always fine to shoot (that is how a teammate is saved from it);
 * - a lit one whose blast (the radius it reports itself, measured to the edge of the body like the game's
 *   AreaDamage does) reaches a teammate, person or AI, standing or downed, or the shooter, is not shot:
 *   a bullet only takes the 0.7 s in which the person can still step out of it, and cannot stop the blast.
 *
 * G72, fuel barrels: a bullet sets a barrel off when it hits the barrel's hit box before it reaches the zombie
 * (FuelBarrelTargets, the game's own test, through the hazard's `hit`), and the blast then hurts everyone whose body
 * is within the barrel's `blastRadius` (flat, like AreaDamage). `refresh` keeps only the barrels whose blast would
 * reach the shooter or a teammate; `targetLineBlocked` and `aimBlocked` ask whether a shot at a zombie, or along the
 * current aim, would run into one of those. Nothing is asked of the level geometry: a wall in between is ignored.
 *
 * Walls and height are ignored on purpose (a wall may shield someone; the bot just does not take the chance).
 * Pure numbers, no DOM, no three.js.
 */
export class BlastSafety {
  constructor({ eyeHeight = 1.7 } = {}) {
    this.eyeHeight = eyeHeight;
    /** The barrels (hazards) whose blast would hurt the shooter or a teammate, from the last `refresh`. */
    this.dangerous = [];
    this._eye = { x: 0, y: 0, z: 0 };
    this._direction = { x: 0, y: 0, z: 0 };
  }

  /** Takes the barrels in the world; keeps those whose blast would reach `self` or a hurtable teammate. */
  refresh(hazards, self, team) {
    const dangerous = this.dangerous;
    dangerous.length = 0;
    if (hazards.length === 0) return;
    const mates = team.hurtable();
    for (const hazard of hazards) {
      if (this._reaches(hazard, self) || mates.some(mate => this._reaches(hazard, mate))) dangerous.push(hazard);
    }
  }

  /** Whether a shot from the eyes of `self` at the chest of `contact` would hit a dangerous barrel first. */
  targetLineBlocked(self, contact) {
    if (this.dangerous.length === 0) return false;
    const eye = this._eyeOf(self);
    const dx = contact.x - eye.x;
    const dy = (contact.y ?? 0) + (contact.height ?? 1.8) * 0.6 - eye.y;
    const dz = contact.z - eye.z;
    const length = Math.hypot(dx, dy, dz);
    if (length < 1e-6) return false;
    Object.assign(this._direction, { x: dx / length, y: dy / length, z: dz / length });
    return this._hits(eye, this._direction, length);
  }

  /** Whether a shot along the view (yaw 0 looks toward −Z, positive pitch up) would hit a dangerous barrel within `range`. */
  aimBlocked(self, yaw, pitch, range) {
    if (this.dangerous.length === 0) return false;
    const flat = Math.cos(pitch);
    Object.assign(this._direction, { x: -Math.sin(yaw) * flat, y: Math.sin(pitch), z: -Math.cos(yaw) * flat });
    return this._hits(this._eyeOf(self), this._direction, range);
  }

  _eyeOf(self) {
    return Object.assign(this._eye, { x: self.x, y: (self.y ?? 0) + this.eyeHeight, z: self.z });
  }

  _hits(eye, direction, range) {
    for (const hazard of this.dangerous) if (hazard.hit(eye, direction, range) <= range) return true;
    return false;
  }

  /**
   * @param {{x: number, z: number, blastRadius?: number, fusing?: boolean}} contact  a sighting of a zombie
   * @param {{x: number, z: number, radius?: number}} self  the shooter
   * @param {{hurtable(): Array<{x: number, z: number, radius?: number}>}} team
   */
  allows(contact, self, team) {
    if (!contact.fusing || !(contact.blastRadius > 0)) return true;
    if (this._reaches(contact, self)) return false;
    for (const mate of team.hurtable()) if (this._reaches(contact, mate)) return false;
    return true;
  }

  _reaches(contact, body) {
    return Math.hypot(body.x - contact.x, body.z - contact.z) - (body.radius ?? 0) <= contact.blastRadius;
  }
}
