/**
 * A short trail of what happened to the mouse capture, for `?debug=1`: every pointerlockchange and
 * pointerlockerror, plus the window losing focus or the tab hiding, each with a snapshot of the game
 * (state, downed, ...) taken at that moment. It only records and prints; it never changes the lock.
 * Read it in the console as `window.__lockLog`.
 */
export class PointerLockLog {
  /**
   * @param {Document} doc
   * @param {Window} win
   * @param {() => object} snapshot  what to note about the game right now
   * @param {{max?: number, now?: () => number, print?: (line: string, entry: object) => void}} [options]
   */
  constructor(doc, win, snapshot, { max = 50, now = () => performance.now(), print = (line) => console.info(line) } = {}) {
    this.doc = doc;
    this.win = win;
    this.snapshot = snapshot;
    this.max = max;
    this.now = now;
    this.print = print;
    this.entries = [];
    this.handlers = [
      [doc, 'pointerlockchange', () => this.record('pointerlockchange')],
      [doc, 'pointerlockerror', () => this.record('pointerlockerror')],
      [doc, 'visibilitychange', () => this.record('visibilitychange')],
      [win, 'blur', () => this.record('blur')],
      [win, 'focus', () => this.record('focus')],
    ];
    for (const [target, type, handler] of this.handlers) target.addEventListener(type, handler);
  }

  record(type) {
    let state;
    try {
      state = this.snapshot();
    } catch (error) {
      state = { snapshotError: String(error?.message ?? error) };
    }
    const entry = { time: Math.round(this.now()), type, locked: Boolean(this.doc.pointerLockElement),
      hidden: Boolean(this.doc.hidden), focused: this.doc.hasFocus?.() ?? null, ...state };
    this.entries.push(entry);
    if (this.entries.length > this.max) this.entries.shift();
    this.print('[pointerlock] ' + JSON.stringify(entry), entry);
    return entry;
  }

  dispose() {
    for (const [target, type, handler] of this.handlers) target.removeEventListener(type, handler);
  }
}
