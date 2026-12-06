export const CREATE_INTENT_KEY = 'net:create-level';

/**
 * 「Create a team as soon as this tab is on level X」, kept in sessionStorage (this tab only: it
 * survives the reload and cannot be shared by a URL). A room must be created by a page already
 * on its level, so choosing another chapter opens that page first and creates after it loaded.
 */
export class CreateIntent {
  /** @param {{getItem(key: string): string|null, setItem(key: string, value: string): void, removeItem(key: string): void}|null} storage */
  constructor(storage) {
    this.storage = storage;
  }

  save(level) {
    try {
      this.storage?.setItem(CREATE_INTENT_KEY, level);
    } catch {
      // No storage: the page still reloads on the chapter, the player presses create again there.
    }
  }

  pending(level) {
    try {
      return Boolean(this.storage) && this.storage.getItem(CREATE_INTENT_KEY) === level;
    } catch {
      return false;
    }
  }

  /** Whether an intent for `level` was waiting. Always clears it, so a stale one never fires later. */
  take(level) {
    const hit = this.pending(level);
    try {
      this.storage?.removeItem(CREATE_INTENT_KEY);
    } catch {
      // Nothing to clear.
    }
    return hit;
  }
}
