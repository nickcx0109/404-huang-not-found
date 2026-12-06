/** A place the players use with E from within a reach, measured from the edge of the player's body. */
export class ReachSpot {
  /**
   * @param {string} id
   * @param {{x: number, z: number}} spot
   * @param {number} radius  metres from the player's edge
   */
  constructor(id, { x, z }, radius) {
    if (!(radius >= 0)) throw new RangeError('Invalid reach');
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw new TypeError('Invalid spot');
    this.id = id;
    this.x = x;
    this.z = z;
    this.radius = radius;
  }

  distanceTo(player) {
    return Math.hypot(this.x - player.position.x, this.z - player.position.z) - (player.body?.radius ?? 0);
  }

  reaches(player) {
    return this.distanceTo(player) <= this.radius;
  }

  /** Alive and on their feet. */
  static standing(player) {
    return Boolean(player?.damageable?.alive) && !player.downed;
  }

  /** Fills `out` the way the other interaction parts do (see FuelField) and returns it. */
  static offer(out, verb, note) {
    out.name = '';
    out.swap = false;
    out.full = false;
    out.verb = verb;
    out.note = note;
    return out;
  }
}
