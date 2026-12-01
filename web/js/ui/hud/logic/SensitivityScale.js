import { SETTINGS_DEFAULTS } from '../../../core/Settings.js';

/**
 * Mouse sensitivity as players read it: a multiple of the game's default, so 1.00× is how the
 * game ships and 2.00× turns twice as fast. Only the display changes; the stored setting stays
 * the raw value PlayerController uses, so saved settings keep working.
 */
export class SensitivityScale {
  /** @param {number} [base]  the raw value shown as 1.00× */
  constructor(base = SETTINGS_DEFAULTS.sensitivity) {
    if (!(base > 0)) throw new RangeError('The base sensitivity must be positive');
    this.base = base;
  }

  /** @param {number} value  the stored sensitivity @returns {number} e.g. 1.5 */
  multiplier(value) {
    return Number.isFinite(value) ? value / this.base : 1;
  }

  /** The stored value for a multiplier. */
  valueOf(multiplier) {
    return multiplier * this.base;
  }

  /** "1.00×" */
  format(value) {
    return this.multiplier(value).toFixed(2) + '×';
  }
}
