/**
 * A test-only way in (`?play=1&start=1`, G100): the page skips the title sequence and the main menu
 * and opens on the start screen of the chapter that holds the level in the URL (any floor of it,
 * such as `ch3_2f` or `ch3_roof`), in single-player mode, as if that chapter had been chosen.
 * Without the parameter nothing changes: only a ChapterTicket opens a chapter's start screen.
 */
export class StartShortcut {
  /** @param {boolean} asked  the URL asked for it */
  constructor(asked = false) {
    this.asked = Boolean(asked);
  }

  /** Reads `start` from a query string; `start=0` or no `start` means off. */
  static fromSearch(search = '') {
    const params = new URLSearchParams(search);
    return new StartShortcut(params.has('start') && params.get('start') !== '0');
  }

  /**
   * The chapter whose start screen opens first, or null for the usual flow.
   * @param {{ofLevel(level: string): object|null}} catalog
   * @param {string} level  @param {boolean} ticketed  a ChapterTicket was taken for this level
   */
  chapterFor(catalog, level, ticketed = false) {
    return ticketed || this.asked ? catalog.ofLevel(level) : null;
  }
}
