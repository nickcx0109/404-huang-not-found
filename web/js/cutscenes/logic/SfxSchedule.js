const EPSILON = 1e-9;

/**
 * Says which sound effects of a shot are due as its clock moves. Cues are
 * `{ at }` objects. Each cue fires once per pass; after a jump (`reset`) the
 * cues already behind the new time are skipped, not fired in a burst.
 */
export class SfxSchedule {
  #cues;
  #next = 0;

  constructor(cues) {
    this.#cues = [...cues].sort((a, b) => a.at - b.at);
  }

  /** Puts the playhead at `local` seconds: cues at or after it are still to come. */
  reset(local = 0) {
    this.#next = this.#cues.findIndex(cue => cue.at >= local - EPSILON);
    if (this.#next < 0) this.#next = this.#cues.length;
  }

  /** Cues whose time has come by `local`, each returned once. */
  due(local) {
    const fired = [];
    while (this.#next < this.#cues.length && this.#cues[this.#next].at <= local + EPSILON) {
      fired.push(this.#cues[this.#next++]);
    }
    return fired;
  }

  get remaining() {
    return this.#cues.length - this.#next;
  }
}
