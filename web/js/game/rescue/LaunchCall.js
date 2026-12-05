import { ReachSpot } from '../access/ReachSpot.js';

/**
 * The rocket's launch spot. Offers nothing while inactive (the boss still lives, or it already launched);
 * while its lock is closed (Huang not there yet) E does nothing here and the prompt says why.
 */
export class LaunchCall extends ReachSpot {
  /**
   * @param {string} id
   * @param {{x: number, z: number}} spot
   * @param {{radius: number, active: () => boolean, lock: import('../access/ElevatorLock.js').ElevatorLock,
   *   onLaunch: (player: object, ctx: object) => void}} hooks
   */
  constructor(id, spot, { radius, active, lock, onLaunch }) {
    super(id, spot, radius);
    this._active = active;
    this.lock = lock;
    this._onLaunch = onLaunch;
  }

  offerFor(player, out = {}, time = 0) {
    if (!this._active() || !this.reaches(player)) return null;
    const missing = this.lock.missing;
    if (missing !== null) return ReachSpot.offer(out, null, missing);
    return ReachSpot.offer(out, 'prompt.launch.go', null);
  }

  take(player, ctx) {
    if (!this._active() || !ReachSpot.standing(player) || !this.reaches(player) || !this.lock.open) return false;
    this._onLaunch(player, ctx);
    return true;
  }
}
