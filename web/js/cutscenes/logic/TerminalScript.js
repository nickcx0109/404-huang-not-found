/** What a terminal line means; each level has its own colour in the stylesheet (`cs-term-<level>`). */
export const TERMINAL_LEVELS = ['info', 'ok', 'warn', 'error', 'dim'];

const COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function seconds(value, fallback, label, min = 0) {
  if (value === undefined) return fallback;
  if (!(Number.isFinite(value) && value >= min)) throw new RangeError(`terminal ${label} must be a number${min > 0 ? ' > 0' : ' >= 0'}`);
  if (min > 0 && value === 0) throw new RangeError(`terminal ${label} must be > 0`);
  return value;
}

/**
 * The typing of a terminal screen, as pure timing: give it a time and it says which
 * lines are on screen and how much of each is typed.
 *
 * Options: `charSeconds` (default 0.035 per character), `lineGapSeconds` (pause between
 * lines, 0.3), `startDelay` (0.3), `holdSeconds` (stay after the last character, 1.2).
 * A line is a string or `{ text, level?, color?, charSeconds?, pauseBefore? }`:
 * `level` is one of TERMINAL_LEVELS (default `info`), `color` a `#hex` colour that wins
 * over the level, `pauseBefore` extra seconds of silence before this line.
 */
export class TerminalScript {
  constructor({ lines, charSeconds, lineGapSeconds, startDelay, holdSeconds } = {}) {
    if (!Array.isArray(lines) || lines.length === 0) throw new RangeError('A terminal shot needs at least one line');
    const defaultChar = seconds(charSeconds, 0.035, 'charSeconds', 1e-9);
    const gap = seconds(lineGapSeconds, 0.3, 'lineGapSeconds');
    const hold = seconds(holdSeconds, 1.2, 'holdSeconds');
    let cursor = seconds(startDelay, 0.3, 'startDelay');

    this.lines = lines.map((line, index) => {
      const spec = typeof line === 'string' ? { text: line } : { ...line };
      if (typeof spec.text !== 'string' || spec.text.length === 0) throw new RangeError(`terminal line ${index} has no text`);
      const level = spec.level ?? 'info';
      if (!TERMINAL_LEVELS.includes(level)) {
        throw new RangeError(`terminal line ${index} has unknown level "${level}" (known: ${TERMINAL_LEVELS.join(', ')})`);
      }
      if (spec.color !== undefined && !(typeof spec.color === 'string' && COLOR.test(spec.color))) {
        throw new RangeError(`terminal line ${index} colour must be #rgb or #rrggbb`);
      }
      const perChar = seconds(spec.charSeconds, defaultChar, `line ${index} charSeconds`, 1e-9);
      const start = cursor + (index === 0 ? 0 : gap) + seconds(spec.pauseBefore, 0, `line ${index} pauseBefore`);
      const typedAt = start + spec.text.length * perChar;
      cursor = typedAt;
      return { text: spec.text, level, color: spec.color ?? null, start, perChar, typedAt };
    });
    this.hold = hold;
  }

  /** Seconds until the last character is typed and held. */
  get duration() {
    return this.lines[this.lines.length - 1].typedAt + this.hold;
  }

  #count(line, t) {
    return Math.min(line.text.length, Math.floor((t - line.start) / line.perChar) + 1);
  }

  /**
   * What is on screen at `t`: `lines` (the started ones, with the part typed so far),
   * `active` (index of the line the cursor is on, -1 before the first), `typing`,
   * and `errorAge` (seconds since the newest error line began; Infinity if none).
   */
  at(t) {
    const lines = [];
    let errorAge = Infinity;
    for (const line of this.lines) {
      if (t < line.start) break;
      const count = this.#count(line, t);
      lines.push({ text: line.text.slice(0, count), level: line.level, color: line.color, done: count >= line.text.length });
      if (line.level === 'error') errorAge = t - line.start;
    }
    const active = lines.length - 1;
    return { lines, active, typing: active >= 0 && !lines[active].done, errorAge };
  }

  /** Non-space characters typed so far; never goes down. Drives the key clicks. */
  keystrokes(t) {
    let total = 0;
    for (const line of this.lines) {
      if (t < line.start) break;
      total += line.text.slice(0, this.#count(line, t)).replace(/\s/g, '').length;
    }
    return total;
  }

  /** Whether the block cursor is lit: solid while typing, blinking when idle. */
  cursorOn(t, blinkSeconds = 0.5) {
    if (this.at(t).typing) return true;
    return Math.floor(Math.max(0, t) / blinkSeconds) % 2 === 0;
  }
}
