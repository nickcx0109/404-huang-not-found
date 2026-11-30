/** URL parameters that belong to one visit of one level and must not follow the player to another. */
const PER_VISIT = Object.freeze(['from', 'spawn', 'join', 'intro', 'shot']);

/**
 * Starts the chapter a player chose in the menu:
 *   - the chapter's opening cutscene first, when there is one to play;
 *   - otherwise straight into the game: at once when the chapter's first level is already loaded,
 *     else by loading that level.
 * Before leaving the page it issues a ChapterTicket, so the page that comes next (after the
 * cutscene, or the other level) goes to 「點一下開始」 instead of the menu.
 * Pure logic: the page's address, the navigation and the start are injected.
 */
export class ChapterLauncher {
  /**
   * @param {object} parts
   * @param {string} parts.currentLevel  the level this page shows
   * @param {{issue(level: string): boolean}} parts.tickets
   * @param {{urlFor(chapter: object): string|null}} parts.openings
   * @param {(url: string) => void} parts.navigate  loads another page
   * @param {() => string} [parts.search]  the page's query string
   */
  constructor({ currentLevel, tickets, openings, navigate, search = () => globalThis.location?.search ?? '' }) {
    this.currentLevel = currentLevel;
    this.tickets = tickets;
    this.openings = openings;
    this.navigate = navigate;
    this.search = search;
  }

  /** The query string that shows `level`, keeping the page's lasting options (play, server, quality, ...). */
  static levelSearch(search, level) {
    const params = new URLSearchParams(search);
    for (const key of PER_VISIT) params.delete(key);
    params.set('level', level);
    params.set('play', '1');
    return '?' + params.toString();
  }

  /**
   * @param {{id: string, level: string, opening?: string|null}} chapter
   * @param {() => void} start  begins the game on this page (takes the mouse)
   * @returns {'started'|'opening'|'level'} what happened
   */
  launch(chapter, start) {
    const opening = this.openings.urlFor(chapter);
    if (!opening && chapter.level === this.currentLevel) {
      start();
      return 'started';
    }
    this.tickets.issue(chapter.level);
    this.navigate(opening ?? ChapterLauncher.levelSearch(this.search(), chapter.level));
    return opening ? 'opening' : 'level';
  }
}
