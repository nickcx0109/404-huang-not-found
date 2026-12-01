/**
 * Keeps the camera from jumping when the feet snap to a new height (a step up a curb, a drop off
 * a kerb). `jolt(delta)` says the feet moved by `delta` metres at once; the eye stays where it was and
 * `offset` (a negative lag for a step up) fades back to 0, so the view glides to the new height.
 * Pure numbers, no DOM.
 */
export class EyeSmoother {
  /** @param {{rate?: number}} [options]  rate: how fast the lag fades (1/s) */
  constructor({ rate = 11 } = {}) {
    if (!(rate > 0)) throw new RangeError('Invalid eye smoothing rate');
    this.rate = rate;
    this.offset = 0;
  }

  jolt(delta) {
    this.offset -= delta;
  }

  update(dt) {
    if (this.offset === 0) return;
    this.offset *= Math.exp(-this.rate * dt);
    if (Math.abs(this.offset) < 1e-4) this.offset = 0;
  }

  reset() {
    this.offset = 0;
  }
}
