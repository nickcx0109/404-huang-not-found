/**
 * How many clips a cutscene fetches at once. The clips of an opening are played in order, so on a
 * slow line the first ones must not share the bandwidth with the last: only `limit` loads run at a
 * time, and the next one starts as soon as one of them has settled. Pure: it only runs the
 * functions it is given.
 */
export class LoadWindow {
  #running = 0;
  #waiting = [];

  /** @param {number} [limit]  loads running at once */
  constructor(limit = 3) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError('A load window needs a whole limit of at least 1');
    this.limit = limit;
  }

  get running() {
    return this.#running;
  }

  get waiting() {
    return this.#waiting.length;
  }

  /**
   * Runs `load` (a function returning a promise) now when there is room, otherwise when a place frees up.
   * @param {() => Promise<unknown>} load
   * @returns {boolean} true when it started at once, false when it had to wait its turn
   */
  enqueue(load) {
    if (this.#running < this.limit) {
      this.#start(load);
      return true;
    }
    this.#waiting.push(load);
    return false;
  }

  /** Drops the loads that have not started (the cutscene is over); the running ones settle by themselves. */
  clear() {
    this.#waiting = [];
  }

  #start(load) {
    this.#running++;
    const settle = () => {
      this.#running--;
      const next = this.#waiting.shift();
      if (next) this.#start(next);
    };
    let result;
    try {
      result = Promise.resolve(load());
    } catch {
      result = Promise.resolve();
    }
    result.then(settle, settle);
  }
}
