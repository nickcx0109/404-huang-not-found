import { Entity } from '../../entities/Entity.js';

/** The freight lift's loading spot: a barrel on a player's back can be put in from within `radius`. */
export class FuelDepot extends Entity {
  constructor(id, position, { radius = 1.6 } = {}) {
    super(id, position);
    if (!(radius >= 0)) throw new RangeError('Invalid fuel depot reach');
    this.radius = radius;
  }

  distanceTo(player) {
    return Math.hypot(this.position.x - player.position.x, this.position.z - player.position.z) - (player.body?.radius ?? 0);
  }

  reachableBy(player) {
    return this.distanceTo(player) <= this.radius;
  }
}
