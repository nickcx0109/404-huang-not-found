/**
 * A boss's health as the HUD bar sees it: how full the bar is (0..1, rounded so tiny changes do not
 * redraw), whether the value just went down (a hit), and which phase the fight is in. No DOM.
 */
export class GaugeMeter {
  /** @param {{steps?: number}} options  the bar's resolution: the ratio is rounded to 1 / steps */
  constructor({ steps = 1000 } = {}) {
    if (!Number.isInteger(steps) || steps < 1) throw new RangeError('Invalid gauge steps');
    this.steps = steps;
    this.reset();
  }

  /** value / max clamped to 0..1 and rounded to the bar's resolution; 0 when the numbers make no sense. */
  ratioOf(value, max) {
    if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
    const ratio = Math.min(1, Math.max(0, value / max));
    return Math.round(ratio * this.steps) / this.steps;
  }

  /**
   * Stores this frame's gauge.
   * @param {{value: number, max: number, phase?: number}} gauge
   * @returns {boolean} true when the value is lower than the last one stored (not on the first)
   */
  set(gauge) {
    const value = Number.isFinite(gauge.value) ? gauge.value : 0;
    const dropped = this.value !== null && value < this.value;
    this.value = value;
    this.ratio = this.ratioOf(value, gauge.max);
    this.phase = gauge.phase === 2 ? 2 : 1;
    return dropped;
  }

  /** In the second phase the bar looks different. */
  get enraged() {
    return this.phase === 2;
  }

  /** Forgets the last gauge, so the next one shown is not taken for a hit. */
  reset() {
    this.value = null;
    this.ratio = 0;
    this.phase = 1;
  }
}
