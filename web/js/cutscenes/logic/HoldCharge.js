/**
 * Press-and-hold charge: full after the key has been held for `seconds` without
 * letting go. Pure timing logic, the caller says what time it is (in seconds).
 */
export class HoldCharge {
  constructor(seconds = 2) {
    if (!(Number.isFinite(seconds) && seconds > 0)) throw new RangeError('HoldCharge needs seconds > 0');
    this.seconds = seconds;
    this.since = null;
  }

  get holding() {
    return this.since !== null;
  }

  /** Starts charging at `now`; pressing again while holding does not start over. */
  press(now) {
    this.since ??= now;
  }

  /** Letting go empties the charge. */
  release() {
    this.since = null;
  }

  /** How full the charge is at `now`, from 0 to 1. */
  progress(now) {
    if (this.since === null) return 0;
    return Math.min(1, Math.max(0, (now - this.since) / this.seconds));
  }
}
