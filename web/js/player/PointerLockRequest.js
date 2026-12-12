const CAPABILITY_ERRORS = new Set(['NotSupportedError', 'TypeError']);

/**
 * Requests the pointer lock: a plain `requestPointerLock()` by default. With `raw: true` (`?raw=1`) it first asks for
 * raw mouse movement (`unadjustedMovement`) and falls back to the ordinary lock when the browser says it cannot.
 * Raw input is opt-in because the lock was suspected of being released by the browser or OS after it was added.
 *
 * Chrome refuses a new lock for a moment after the player pressed Esc (and while the page has no focus),
 * so a refusal is retried with a short backoff instead of being swallowed. Every attempt is bounded by a
 * timeout so a request that never settles cannot block later ones, and when the retries run out the
 * `onGiveUp` callback lets the owner show its click-to-resume layer.
 */
export class PointerLockRequest {
  /**
   * @param {object} [options]
   * @param {{setTimeout: Function, clearTimeout: Function, now: Function}} [options.clock]  injectable timers
   * @param {boolean} [options.raw]          try raw (unadjusted) movement first; default false
   * @param {number} [options.retryMs]       pause between rounds
   * @param {number} [options.retryWindowMs] how long to keep retrying after the first refusal
   * @param {number} [options.attemptTimeoutMs] longest wait for one request to settle
   * @param {() => void} [options.onGiveUp]  called when the lock could not be taken
   * @param {(info: {name: string, message: string, variant: 'raw'|'plain'}) => void} [options.onRefused]  called for each refused attempt (debug log)
   */
  constructor(element, doc, {
    clock = { setTimeout: (...a) => globalThis.setTimeout(...a), clearTimeout: id => globalThis.clearTimeout(id), now: () => Date.now() },
    raw = false, retryMs = 150, retryWindowMs = 2000, attemptTimeoutMs = 1500, onGiveUp = null, onRefused = null,
  } = {}) {
    this.element = element;
    this.doc = doc;
    this.clock = clock;
    this.raw = raw;
    /** Which request made the current lock: 'raw', 'plain' or null (none yet), for the debug log. */
    this.variant = null;
    this.retryMs = retryMs;
    this.retryWindowMs = retryWindowMs;
    this.attemptTimeoutMs = attemptTimeoutMs;
    this.onGiveUp = onGiveUp;
    this.onRefused = onRefused;
    this.pending = null;
    this.disposed = false;
    /** Set once the browser said it cannot do raw input (a gesture or cooldown refusal does not count). */
    this.rawRefused = false;
    this.cancelAttempt = null;
    this.cancelWait = null;
  }

  get locked() {
    return this.doc.pointerLockElement === this.element;
  }

  request() {
    if (this.disposed || this.locked || !this.element.requestPointerLock) return;
    this.pending ??= this._run();
    return this.pending;
  }

  async _run() {
    const deadline = this.clock.now() + this.retryWindowMs;
    try {
      for (;;) {
        if (await this._round()) return;
        if (this._stopped() || this.clock.now() + this.retryMs > deadline || this._unfocused()) break;
        await this._wait(this.retryMs);
        if (this._stopped()) return;
      }
      if (!this._stopped()) this.onGiveUp?.();
    } finally {
      this.pending = null;
    }
  }

  _stopped() {
    return this.disposed || this.locked;
  }

  _unfocused() {
    return this.doc.hasFocus?.() === false;
  }

  /** One raw try, then one plain try. True when the lock was taken (or is no longer wanted). */
  async _round() {
    if (this.raw && !this.rawRefused) {
      try {
        await this._attempt({ unadjustedMovement: true });
        this.variant = 'raw';
        return true;
      } catch (error) {
        if (this._stopped()) return true;
        this._refused(error, 'raw');
        if (CAPABILITY_ERRORS.has(error?.name)) this.rawRefused = true;
      }
    }
    try {
      await this._attempt();
      this.variant = 'plain';
      return true;
    } catch (error) {
      if (this._stopped()) return true;
      this._refused(error, 'plain');
      return false;
    }
  }

  /** Reports a refusal to the debug log; a logging bug must never break locking. */
  _refused(error, variant) {
    try {
      this.onRefused?.({ name: String(error?.name ?? 'Error'), message: String(error?.message ?? error), variant });
    } catch { /* ignore */ }
  }

  _attempt(options) {
    return new Promise((resolve, reject) => {
      let timer = null;
      let listening = false;
      const finish = callback => {
        this.clock.clearTimeout(timer);
        if (listening) {
          this.doc.removeEventListener('pointerlockchange', onChange);
          this.doc.removeEventListener('pointerlockerror', onError);
        }
        this.cancelAttempt = null;
        callback();
      };
      const onChange = () => { if (this.locked) finish(resolve); };
      const onError = () => finish(() => reject(new Error('pointerlockerror')));
      this.cancelAttempt = () => finish(resolve);
      timer = this.clock.setTimeout(() => finish(() => reject(new Error('pointer lock timed out'))), this.attemptTimeoutMs);
      let result;
      try {
        result = options ? this.element.requestPointerLock(options) : this.element.requestPointerLock();
      } catch (error) {
        finish(() => reject(error));
        return;
      }
      if (result?.then) {
        result.then(() => finish(resolve), error => finish(() => reject(error)));
        return;
      }
      if (this.locked) { finish(resolve); return; }
      // Older implementations report success or failure via document events only.
      listening = true;
      this.doc.addEventListener('pointerlockchange', onChange);
      this.doc.addEventListener('pointerlockerror', onError);
    });
  }

  _wait(ms) {
    return new Promise(resolve => {
      const timer = this.clock.setTimeout(() => { this.cancelWait = null; resolve(); }, ms);
      this.cancelWait = () => { this.clock.clearTimeout(timer); this.cancelWait = null; resolve(); };
    });
  }

  dispose() {
    this.disposed = true;
    this.cancelAttempt?.();
    this.cancelWait?.();
  }
}
