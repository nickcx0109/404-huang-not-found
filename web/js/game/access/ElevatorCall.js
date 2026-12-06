import { ReachSpot } from './ReachSpot.js';

/** Marker type of the elevator in a level file. */
export const ELEVATOR_MARKER = 'elevator';

/** The elevator's call button. While its lock is closed, E does nothing here and the prompt says what is missing. */
export class ElevatorCall extends ReachSpot {
  /**
   * @param {string} id
   * @param {{x: number, z: number}} spot
   * @param {{radius: number, lock: import('./ElevatorLock.js').ElevatorLock, onRide: (player: object, ctx: object) => void}} hooks
   */
  constructor(id, spot, { radius, lock, onRide }) {
    super(id, spot, radius);
    this.lock = lock;
    this._onRide = onRide;
  }

  offerFor(player, out = {}, time = 0) {
    if (!this.reaches(player)) return null;
    const missing = this.lock.missing;
    if (missing !== null) return ReachSpot.offer(out, null, missing);
    return ReachSpot.offer(out, 'prompt.elevator.ride', null);
  }

  take(player, ctx) {
    if (!ReachSpot.standing(player) || !this.reaches(player) || !this.lock.open) return false;
    this._onRide(player, ctx);
    return true;
  }
}
