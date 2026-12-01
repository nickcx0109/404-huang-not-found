const DEFAULT_SEPARATOR = '　◆　';

/**
 * A news ticker: the items run right to left in order, one after another.
 * Pure timing; the caller measures the text and the box and applies the offset.
 * `speed` is in box widths per second, so the pace looks the same at any window size.
 */
export class Ticker {
  /** @param {string[]} items */
  constructor(items, { speed = 0.12, separator = DEFAULT_SEPARATOR, loop = true } = {}) {
    if (!Array.isArray(items) || items.length === 0) throw new RangeError('A ticker needs at least one item');
    if (items.some(item => typeof item !== 'string' || !item.trim())) throw new RangeError('Ticker items must be non-empty strings');
    if (!(Number.isFinite(speed) && speed > 0)) throw new RangeError('Ticker speed must be > 0');
    if (typeof loop !== 'boolean') throw new RangeError('Ticker loop must be true or false');
    this.items = [...items];
    this.speed = speed;
    this.loop = loop;
    this.text = this.items.join(separator);
  }

  /** Seconds for the text to cross from just outside the right edge to just outside the left edge. */
  period(textWidth, viewWidth) {
    return (viewWidth + textWidth) / (this.speed * viewWidth);
  }

  /** Horizontal offset in pixels of the text's left edge at `t` seconds. */
  offset(t, textWidth, viewWidth) {
    if (!(viewWidth > 0)) return 0;
    const period = this.period(textWidth, viewWidth);
    const time = Math.max(0, t);
    const phase = this.loop ? time % period : Math.min(time, period);
    return viewWidth - phase * this.speed * viewWidth;
  }
}
