/** The hidden chapter select: C pressed five times within two seconds on the main menu. */
export const SECRET_CODE = 'KeyC';
export const SECRET_PRESSES = 5;
export const SECRET_WITHIN_MS = 2000;

/**
 * Spots one key pressed quickly several times in a row: a shortcut nobody finds by accident and
 * no hint shows (the demo's way into the chapter select). Any other key, a held key's repeats and
 * the key with Ctrl, Alt or ⌘ (Ctrl+C copies) do not count, and another key starts over.
 * Pure: it reads `code`, `repeat` and the modifier flags of a keydown, and the clock is injected.
 */
export class SecretKeySequence {
  /**
   * @param {{code?: string, presses?: number, withinMs?: number, now?: () => number}} [options]
   *   code: KeyboardEvent.code (the physical key, so it works with any keyboard layout or IME);
   *   now: milliseconds
   */
  constructor({ code = SECRET_CODE, presses = SECRET_PRESSES, withinMs = SECRET_WITHIN_MS, now = () => Date.now() } = {}) {
    if (!Number.isInteger(presses) || presses < 2) throw new RangeError('A key sequence needs at least two presses');
    this.code = code;
    this.presses = presses;
    this.withinMs = withinMs;
    this.now = now;
    this.times = [];
  }

  /**
   * One keydown. True on the press that completes the sequence; it then starts over, so the next
   * five presses are needed for the next time.
   * @param {{code?: string, repeat?: boolean, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean}} event
   */
  press(event) {
    if (event?.repeat) return false;
    if (event?.code !== this.code || event.ctrlKey || event.altKey || event.metaKey) {
      this.reset();
      return false;
    }
    const time = this.now();
    this.times = this.times.filter(earlier => time - earlier <= this.withinMs);
    this.times.push(time);
    if (this.times.length < this.presses) return false;
    this.reset();
    return true;
  }

  /** Forgets the presses so far. */
  reset() {
    this.times = [];
  }
}
