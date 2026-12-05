/** Game states in which the carry line is on screen (the same as the fuel tally). */
const SHOWN_STATES = new Set(['playing', 'wave-break']);

/**
 * Decides what the carry line says: the language key of what the player has on their back for the
 * objective (PlayerStatus.carrying), or nothing. No DOM: CarryWidget asks it every frame and touches
 * the page only when `read` says the answer changed; `appeared` tells it to play the short pop-in.
 */
export class CarryNotice {
  constructor() {
    /** Language key on screen now, or null when the line is hidden. */
    this.key = null;
    /** True after a read in which the line went from hidden to shown (a barrel was just lifted). */
    this.appeared = false;
  }

  /** The key to show for a status, or null. */
  static keyOf(status) {
    const key = status?.carrying;
    return SHOWN_STATES.has(status?.state) && typeof key === 'string' && key !== '' ? key : null;
  }

  /** @returns {boolean} whether what to show changed since the last read */
  read(status) {
    const key = CarryNotice.keyOf(status);
    const changed = key !== this.key;
    this.appeared = changed && this.key === null;
    this.key = key;
    return changed;
  }
}
