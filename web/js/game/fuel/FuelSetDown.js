/** How far in front of the carrier (centre to centre, metres along the ground) the barrel is set down. */
const AHEAD = 1;
/** Height of the ray that checks the way in front is clear (about the chest). */
const RAY_HEIGHT = 1;

/**
 * E with a fuel barrel on the back and nothing else to use (G107): the barrel goes on the ground about a metre in
 * front of the carrier, where anyone can lift it again; when a wall or a prop is in the way or the spot is outside
 * the level, at the carrier's feet. Same interface as the other things used with E (`take`, `offerFor`); the
 * objective hands it to the session as a last resort (Objective#lastInteractions), so reviving, loading the lift,
 * the key card, the elevator, guns and ammo all come first. Pure logic on the game context; no DOM.
 */
export class FuelSetDown {
  /** @param {import('./FuelField.js').FuelField} field */
  constructor(field) {
    this.field = field;
    this._spot = { x: 0, z: 0 };
    this._origin = { x: 0, y: 0, z: 0 };
    this._direction = { x: 0, y: 0, z: 0 };
  }

  take(player, ctx) {
    if (!this.field.barrelOf(player.id)) return false;
    return this.field.setDown(player, this.spotFor(player, ctx), ctx);
  }

  offerFor(player, out = {}) {
    if (!this.field.barrelOf(player.id)) return null;
    out.name = '';
    out.swap = false;
    out.full = false;
    out.verb = 'prompt.fuel.setDown';
    out.note = null;
    return out;
  }

  /**
   * Where the barrel goes: in front when the way there is clear and a barrel fits there, else at the feet.
   * Yaw 0 looks toward −Z (the player controller's convention).
   */
  spotFor(player, ctx = {}) {
    const { x, z } = player.position;
    const yaw = player.controller?.yaw ?? 0;
    const dx = -Math.sin(yaw);
    const dz = -Math.cos(yaw);
    const spot = this._spot;
    spot.x = x + dx * AHEAD;
    spot.z = z + dz * AHEAD;
    if (this._fits(ctx.collision, player, dx, dz)) return spot;
    spot.x = x;
    spot.z = z;
    return spot;
  }

  _fits(collision, player, dx, dz) {
    if (!collision) return true;
    const { shotRadius, shotHeight } = this.field.rules;
    const floor = player.position.y ?? 0;
    const bounds = collision.bounds;
    const spot = this._spot;
    if (bounds && (spot.x - shotRadius < bounds.minX || spot.x + shotRadius > bounds.maxX
      || spot.z - shotRadius < bounds.minZ || spot.z + shotRadius > bounds.maxZ)) return false;
    this._origin.x = player.position.x;
    this._origin.y = floor + RAY_HEIGHT;
    this._origin.z = player.position.z;
    this._direction.x = dx;
    this._direction.z = dz;
    if (collision.raycast(this._origin, this._direction, AHEAD + shotRadius) < AHEAD + shotRadius) return false;
    return !collision.hit(spot.x, spot.z, shotRadius, floor, floor + shotHeight);
  }
}
