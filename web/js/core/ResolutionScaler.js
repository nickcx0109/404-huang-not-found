const SCALES = [1, 0.85, 0.7, 0.55, 0.5];
const SLOW_FRAME = 1 / 45;
const FAST_FRAME = 1 / 55;

/** Adjust resolution after sustained slow or fast frames. Frame times are in seconds. */
export class ResolutionScaler {
  #step = 0;
  #slow = 0;
  #fast = 0;

  get scale() {
    return SCALES[this.#step];
  }

  resetTiming() {
    this.#slow = 0;
    this.#fast = 0;
  }

  sample(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 0.5) {
      this.resetTiming();
      return false;
    }

    this.#slow = seconds > SLOW_FRAME ? this.#slow + seconds : 0;
    this.#fast = seconds < FAST_FRAME ? this.#fast + seconds : 0;
    const previous = this.#step;
    if (this.#slow >= 2) this.#step = Math.min(this.#step + 1, SCALES.length - 1);
    if (this.#fast >= 5) this.#step = Math.max(this.#step - 1, 0);
    if (this.#step === previous) return false;
    this.resetTiming();
    return true;
  }
}
