/**
 * How many path searches the zombies may start in one simulation step. A search costs about 2 ms on
 * chapter 1; forty zombies that all come due in the same step would stall the server for 80 ms. A zombie
 * that is refused simply asks again on the next step (its own `nextPathAt` is untouched), so the searches
 * spread out over a few steps and every zombie keeps walking on its old route in between.
 *
 * The default allows everything, so a context that never calls `refill()` behaves as before.
 */
export class PathBudget {
  /** @param {number} [perStep]  searches allowed per step; Infinity for no limit */
  constructor(perStep = Infinity) {
    if (!(perStep > 0)) throw new RangeError('PathBudget perStep must be positive');
    this.perStep = perStep;
    this._left = Infinity;
    /** Searches refused since the start, for tuning and tests. */
    this.refused = 0;
  }

  /** Starts a new step. */
  refill() {
    this._left = this.perStep;
  }

  /** True (and spends one) while a search is still allowed in this step. */
  take() {
    if (this._left >= 1) {
      this._left--;
      return true;
    }
    this.refused++;
    return false;
  }
}
