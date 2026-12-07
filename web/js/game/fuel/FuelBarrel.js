import { Entity } from '../../entities/Entity.js';
import { FUEL_RULES } from './FuelRules.js';

/** Where a barrel is in its life. A barrel that is delivered or destroyed never comes back. */
export const BARREL_STATE = Object.freeze({
  GROUND: 'ground', CARRIED: 'carried', DELIVERED: 'delivered', DESTROYED: 'destroyed',
});

/**
 * One fuel barrel. It stands where the level put it until a player lifts it; then it rides on that
 * player's back until it is put in the lift (delivered), blown up (destroyed) or set back down.
 * The barrel only keeps its own state; who may do what and when is FuelField's job.
 */
export class FuelBarrel extends Entity {
  /**
   * @param {string} id  @param {{x: number, z: number}} position  where it stands
   * @param {{radius?: number, visiting?: boolean}} [options]  radius: reach, FUEL_RULES.barrelReach by default; visiting: it was carried in from another floor
   */
  constructor(id, position, { radius = FUEL_RULES.barrelReach, visiting = false } = {}) {
    super(id, position);
    if (!(radius >= 0)) throw new RangeError('Invalid fuel barrel reach');
    this.radius = radius;
    /** True for a barrel carried in from another floor: this floor has no place for it to stand. */
    this.visiting = Boolean(visiting);
    this.home = Object.freeze({ x: this.position.x, z: this.position.z });
    this.state = BARREL_STATE.GROUND;
    this.carrierId = null;
  }

  get onGround() { return this.state === BARREL_STATE.GROUND; }

  get carried() { return this.state === BARREL_STATE.CARRIED; }

  /** Delivered or destroyed: out of the game for good. */
  /** On the ground somewhere other than where the level put it (set down by a carrier who went down). */
  get displaced() {
    return this.onGround && (this.visiting || this.position.x !== this.home.x || this.position.z !== this.home.z);
  }

  get spent() { return this.state === BARREL_STATE.DELIVERED || this.state === BARREL_STATE.DESTROYED; }

  /** Ground distance from the player's edge to the barrel. */
  distanceTo(player) {
    return Math.hypot(this.position.x - player.position.x, this.position.z - player.position.z) - (player.body?.radius ?? 0);
  }

  reachableBy(player) {
    return this.onGround && this.distanceTo(player) <= this.radius;
  }

  /** @returns {boolean} whether the barrel went onto that player's back */
  liftBy(playerId) {
    if (!this.onGround) return false;
    this.state = BARREL_STATE.CARRIED;
    this.carrierId = playerId;
    return true;
  }

  /** The barrel rides with its carrier. */
  follow(position) {
    this.position.x = position.x;
    this.position.z = position.z;
  }

  /**
   * Its carrier went down: the barrel is set on the ground where they fell, and anyone can lift it from there.
   * @returns {boolean} whether it was carried
   */
  setDown(position) {
    if (!this.carried) return false;
    this.state = BARREL_STATE.GROUND;
    this.carrierId = null;
    this.follow(position);
    return true;
  }

  /** Back to where the level put it (its carrier left the game). */
  returnHome() {
    if (!this.carried) return false;
    this.state = BARREL_STATE.GROUND;
    this.carrierId = null;
    this.position.x = this.home.x;
    this.position.z = this.home.z;
    return true;
  }

  deliver() { return this._spend(BARREL_STATE.DELIVERED); }

  destroy() { return this._spend(BARREL_STATE.DESTROYED); }

  _spend(state) {
    if (this.spent) return false;
    this.state = state;
    this.carrierId = null;
    return true;
  }
}
