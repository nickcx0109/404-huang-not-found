import { Shot } from './Shot.js';
import { TerminalScript } from './logic/TerminalScript.js';

/** Seconds the screen jitters when an error line appears (with `glitch: true`). */
const GLITCH_SECONDS = 0.4;
/** Seconds for the bright scan band to cross the screen (with `scanlines: true`). */
const SCAN_SECONDS = 3;

function parseFlag(spec, name) {
  if (spec[name] !== undefined && typeof spec[name] !== 'boolean') throw new RangeError(`terminal ${name} must be true or false`);
  return spec[name] ?? false;
}

/**
 * A black terminal screen that types its lines out one character at a time, with a blinking
 * cursor. Lines can carry a level (`error` is red) or a colour. Optional `scanlines` (a moving
 * bright band) and `glitch` (a jitter when an error line appears).
 *
 * JSON: `{ type: "terminal", lines: ["Pushing firmware v4.0... 100%", { text: "FATAL", level: "error" }],
 *          charSeconds?, lineGapSeconds?, startDelay?, holdSeconds?, scanlines?, glitch? }`.
 * Unless `duration` or a voice says otherwise it lasts until the last line is typed, plus the hold.
 */
export class TerminalShot extends Shot {
  static durationFor(spec, fallback) {
    return fallback ?? new TerminalScript(spec).duration;
  }

  constructor(spec, options) {
    super(spec, options);
    this.script = new TerminalScript(spec);
    this.scanlines = parseFlag(spec, 'scanlines');
    this.glitch = parseFlag(spec, 'glitch');
    this.parts = null;
    this.shown = '';
  }

  resolveDuration(fallback) {
    return fallback ?? this.script.duration;
  }

  keystrokes(local) {
    return this.script.keystrokes(local);
  }

  build() {
    const root = document.createElement('div');
    root.className = 'cs-term';
    const screen = document.createElement('div');
    screen.className = 'cs-term-screen';
    // each line: a coloured row holding the typed text; the cursor is appended after the text
    const lines = this.script.lines.map(({ level, color }) => {
      const row = document.createElement('div');
      row.className = `cs-term-line cs-term-${level}`;
      if (color) row.style.color = color;
      const text = document.createElement('span');
      row.append(text);
      screen.append(row);
      return { row, text };
    });
    const cursor = document.createElement('span');
    cursor.className = 'cs-term-cursor';
    cursor.textContent = '█';
    root.append(screen);
    let sweep = null;
    if (this.scanlines) {
      sweep = document.createElement('div');
      sweep.className = 'cs-term-sweep';
      root.append(sweep);
    }
    this.parts = { root, lines, cursor, sweep, cursorLine: -1 };
    this.shown = '';
    return root;
  }

  update(_progress, timing) {
    const parts = this.parts;
    if (!parts) return;
    const time = timing?.time ?? 0;
    const state = this.script.at(time);
    const signature = JSON.stringify(state.lines.map(line => line.text));
    if (signature !== this.shown) {
      this.shown = signature;
      parts.lines.forEach(({ text }, index) => {
        text.textContent = state.lines[index]?.text ?? '';
      });
    }
    if (state.active !== parts.cursorLine && state.active >= 0) {
      parts.lines[state.active].row.append(parts.cursor);
      parts.cursorLine = state.active;
    }
    parts.cursor.style.visibility = state.active >= 0 && this.script.cursorOn(time) ? 'visible' : 'hidden';
    parts.root.classList.toggle('cs-term-glitch', this.glitch && state.errorAge < GLITCH_SECONDS);
    if (parts.sweep) parts.sweep.style.top = `${((time / SCAN_SECONDS) % 1) * 110 - 10}%`;
  }

  unmount() {
    this.parts = null;
    super.unmount();
  }
}
