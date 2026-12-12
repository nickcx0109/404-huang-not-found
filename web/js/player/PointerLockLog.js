/**
 * A short trail of what happened to the mouse capture, for `?debug=1`: every pointerlockchange and
 * pointerlockerror, plus the window losing focus or the tab hiding, each with a snapshot of the game
 * (state, downed, ...) taken at that moment. When the lock is lost it also notes the keys and mouse buttons seen in the
 * last `lookbackMs`, so a log shows whether Esc or a click was the trigger (no key and no button: the browser or the
 * OS let go by itself). It only records and prints; it never changes the lock.
 * Read it in the console as `window.__lockLog`.
 */
export class PointerLockLog {
  /**
   * @param {Document} doc
   * @param {Window} win
   * @param {() => object} snapshot  what to note about the game right now
   * @param {{max?: number, now?: () => number, print?: (line: string, entry: object) => void}} [options]
   */
  constructor(doc, win, snapshot, { max = 50, lookbackMs = 300, traceExit = false, now = () => performance.now(), print = (line) => console.info(line) } = {}) {
    this.doc = doc;
    this.win = win;
    this.snapshot = snapshot;
    this.max = max;
    this.lookbackMs = lookbackMs;
    /** Recent input: {code, time} per key press, and the last mouse event {buttons, time}. */
    this.recentKeys = [];
    this.lastMouse = null;
    this.now = now;
    this.print = print;
    this.entries = [];
    this.handlers = [
      [doc, 'pointerlockchange', () => this.record('pointerlockchange')],
      [doc, 'pointerlockerror', () => this.record('pointerlockerror')],
      [doc, 'visibilitychange', () => this.record('visibilitychange')],
      [win, 'blur', () => this.record('blur')],
      [win, 'focus', () => this.record('focus')],
      [win, 'keydown', event => this.#noteKey(event)],
      [doc, 'mousedown', event => this.#noteMouse(event)],
      [doc, 'mouseup', event => this.#noteMouse(event)],
    ];
    for (const [target, type, handler] of this.handlers) target.addEventListener(type, handler);
    this.originalExit = null;
    if (traceExit && typeof doc.exitPointerLock === 'function') this.#traceExit();
  }

  /** Wraps document.exitPointerLock so every programmatic release is logged with the code that asked for it. */
  #traceExit() {
    this.originalExit = this.doc.exitPointerLock;
    const log = this;
    this.doc.exitPointerLock = function exitPointerLock(...args) {
      const stack = String(new Error().stack ?? '').split('\n').slice(2, 6).map(line => line.trim());
      log.record('exitPointerLock', { caller: stack });
      return log.originalExit.apply(this, args);
    };
  }

  /** Adds a line of the game's own (a network state change, ...) with the usual snapshot. */
  note(type, extra = {}) {
    return this.record(type, extra);
  }

  #noteKey(event) {
    const time = this.now();
    this.recentKeys.push({ code: event?.code ?? null, time });
    this.recentKeys = this.recentKeys.filter(key => time - key.time <= this.lookbackMs);
  }

  #noteMouse(event) {
    this.lastMouse = { buttons: event?.buttons ?? 0, time: this.now() };
  }

  /** What the player pressed in the last `lookbackMs`: key codes and, if the mouse changed, its button mask. */
  recentInput() {
    const time = this.now();
    const keys = this.recentKeys.filter(key => time - key.time <= this.lookbackMs).map(key => key.code);
    const mouseNow = this.lastMouse && time - this.lastMouse.time <= this.lookbackMs;
    return { recentKeys: keys, recentButtons: mouseNow ? this.lastMouse.buttons : null };
  }

  record(type, extra = {}) {
    let state;
    try {
      state = this.snapshot();
    } catch (error) {
      state = { snapshotError: String(error?.message ?? error) };
    }
    const entry = { time: Math.round(this.now()), type, locked: Boolean(this.doc.pointerLockElement),
      hidden: Boolean(this.doc.hidden), focused: this.doc.hasFocus?.() ?? null, ...state, ...extra };
    if (type === 'pointerlockchange' && !entry.locked) Object.assign(entry, this.recentInput());
    this.entries.push(entry);
    if (this.entries.length > this.max) this.entries.shift();
    this.print('[pointerlock] ' + JSON.stringify(entry), entry);
    return entry;
  }

  dispose() {
    if (this.originalExit) this.doc.exitPointerLock = this.originalExit;
    for (const [target, type, handler] of this.handlers) target.removeEventListener(type, handler);
  }
}
