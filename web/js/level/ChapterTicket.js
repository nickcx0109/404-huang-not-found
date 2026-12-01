export const CHAPTER_TICKET_KEY = '404.chapter-start';
/** A ticket older than this is forgotten: long enough for a cutscene, short enough not to surprise later. */
export const CHAPTER_TICKET_SECONDS = 15 * 60;

/**
 * Remembers, across a page load, that the player chose a chapter in the menu. Choosing another
 * chapter loads another page (and maybe a cutscene first); the ticket tells that page to offer
 * 「點一下開始」 for the chapter instead of the title sequence and the menu again.
 * The store is injected (sessionStorage in the browser) and every access is guarded.
 */
export class ChapterTicket {
  /**
   * @param {{getItem(key: string): string|null, setItem(key: string, value: string): void, removeItem(key: string): void}|null} store
   * @param {{key?: string, now?: () => number, maxSeconds?: number}} [options]  now: milliseconds
   */
  constructor(store = null, { key = CHAPTER_TICKET_KEY, now = () => Date.now(), maxSeconds = CHAPTER_TICKET_SECONDS } = {}) {
    this.store = store;
    this.key = key;
    this.now = now;
    this.maxSeconds = maxSeconds;
  }

  /** The browser's per-tab store, or null where it is refused. */
  static tabStore() {
    try {
      return globalThis.sessionStorage ?? null;
    } catch {
      return null;
    }
  }

  /** The player chose to start on `level`. Returns false when it could not be remembered. */
  issue(level) {
    try {
      this.store?.setItem(this.key, JSON.stringify({ level, at: this.now() }));
      return Boolean(this.store);
    } catch {
      return false;
    }
  }

  /**
   * Uses up the ticket. True when it was issued for `level` and is still fresh; a ticket for
   * another level or an old one is thrown away and the answer is false.
   */
  take(level) {
    let ticket = null;
    try {
      ticket = JSON.parse(this.store?.getItem(this.key) ?? 'null');
      this.store?.removeItem(this.key);
    } catch {
      return false;
    }
    if (!ticket || ticket.level !== level || !Number.isFinite(ticket.at)) return false;
    const age = (this.now() - ticket.at) / 1000;
    return age >= 0 && age <= this.maxSeconds;
  }
}
