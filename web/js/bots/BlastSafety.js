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
 * Walls and height are ignored on purpose (a wall may shield someone; the bot just does not take the chance).
 * Pure numbers, no DOM, no three.js.
 */
export class BlastSafety {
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
