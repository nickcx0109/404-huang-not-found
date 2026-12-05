import { ReachSpot } from './ReachSpot.js';

/** Marker type of the key card in a level file. */
export const KEYCARD_MARKER = 'keycard';
/** Metres from the player's edge (same as a fuel barrel); the marker's `r` only sizes the debug ring. */
export const KEYCARD_REACH = 1.3;

/**
 * The key card on its desk, as something to use with E. Holds no state: the objective says whether the
 * card is gone and whether it may be taken yet.
 */
export class KeycardPickup extends ReachSpot {
  /**
   * @param {string} id
   * @param {{x: number, z: number}} spot
   * @param {{taken: () => boolean, canTake: () => boolean, onTake: (player: object, ctx: object) => void, radius?: number}} hooks
   */
  constructor(id, spot, { taken, canTake, onTake, radius = KEYCARD_REACH }) {
    super(id, spot, radius);
    this._taken = taken;
    this._canTake = canTake;
    this._onTake = onTake;
  }

  offerFor(player, out = {}, time = 0) {
    if (this._taken() || !this.reaches(player)) return null;
    if (!this._canTake()) return ReachSpot.offer(out, null, 'prompt.keycard.fuelFirst');
    return ReachSpot.offer(out, 'prompt.keycard.take', null);
  }

  take(player, ctx) {
    if (!ReachSpot.standing(player) || this._taken() || !this.reaches(player) || !this._canTake()) return false;
    this._onTake(player, ctx);
    return true;
  }
}
