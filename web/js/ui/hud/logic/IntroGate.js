export const INTRO_SEEN_KEY = '404.intro-seen';

/**
 * Decides whether the title sequence plays, once per page load.
 * It plays when the game is opened in a tab for the first time. A reload in the same tab, a debug
 * or automatic run, and a page that is about to join a team or continue a level do not get it.
 * `?intro=1` always plays it and `?intro=0` never does.
 * The store is injected (sessionStorage in the browser) and every access is guarded.
 */
export class IntroGate {
  #pending;

  /**
   * @param {{getItem(key: string): string|null, setItem(key: string, value: string): void}|null} store
   * @param {{param?: string|null, quiet?: boolean, key?: string}} [options]
   *   param: the `intro` URL parameter; quiet: this page load should start without ceremony
   */
  constructor(store = null, { param = null, quiet = false, key = INTRO_SEEN_KEY } = {}) {
    this.store = store;
    this.key = key;
    this.#pending = IntroGate.decide({ param, quiet, seen: this.#seen() });
  }

  /** The rule, as a pure function. */
  static decide({ param = null, quiet = false, seen = false } = {}) {
    if (param === '1') return true;
    if (param === '0') return false;
    return !quiet && !seen;
  }

  /** The browser's per-tab store, or null where it is refused. */
  static tabStore() {
    try {
      return globalThis.sessionStorage ?? null;
    } catch {
      return null;
    }
  }

  get pending() { return this.#pending; }

  /** True exactly once when the sequence should play; remembers that this tab has seen it. */
  take() {
    if (!this.#pending) return false;
    this.#pending = false;
    try {
      this.store?.setItem(this.key, '1');
    } catch {
      // storage blocked: the sequence may play again after a reload
    }
    return true;
  }

  /** This page load goes straight into a game: do not play later either. */
  cancel() {
    this.#pending = false;
  }

  #seen() {
    try {
      return this.store?.getItem(this.key) === '1';
    } catch {
      return false;
    }
  }
}
