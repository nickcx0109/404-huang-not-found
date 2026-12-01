/**
 * How bright a failing neon sign is while it tries to light: dark, a few false starts, then on.
 * The pattern is a list of [from, level] steps over 0..1 of the time it takes, so it is the same
 * on every run and can be tested.
 */
export class SignFlicker {
  static STRIKE = Object.freeze([
    [0, 0], [0.05, 0.9], [0.08, 0], [0.19, 0.5], [0.22, 0.05], [0.25, 0.7], [0.27, 0],
    [0.4, 1], [0.44, 0.2], [0.47, 1], [0.55, 0.6], [0.58, 1], [0.8, 0.85], [0.82, 1],
  ].map(step => Object.freeze(step)));

  /** @param {ReadonlyArray<readonly [number, number]>} [steps]  sorted by their first number */
  constructor(steps = SignFlicker.STRIKE) {
    this.steps = steps;
  }

  /** @param {number} progress  0..1 @returns {number} brightness 0..1 */
  levelAt(progress) {
    const p = Number.isFinite(progress) ? progress : 0;
    let level = 0;
    for (const [from, value] of this.steps) {
      if (p < from) break;
      level = value;
    }
    return level;
  }
}
