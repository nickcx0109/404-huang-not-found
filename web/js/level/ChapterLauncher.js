/** URL parameters that belong to one visit of one level and must not follow the player to another. */
const PER_VISIT = Object.freeze(['from', 'spawn', 'join', 'intro', 'shot']);

/**
 * Starts the chapter a player chose in the menu:
 *   - the chapter's opening cutscene first, when there is one to play;
 *   - otherwise straight into the game: at once when the chapter's first level is already loaded,
 *     else by loading that level.
 * Before leaving the page it issues a ChapterTicket, so the page that comes next (after the
 * cutscene, or the other level) goes to 「點一下開始」 instead of the menu. When the ticket cannot
 * be kept, the cutscene is skipped rather than played in a loop.
 * Pure logic: the page's address, the navigation and the start are injected.
 */
export class ChapterLauncher {
  /**
   * @param {object} parts
   * @param {string} parts.currentLevel  the level this page shows
   * @param {{issue(level: string): boolean}} parts.tickets
   * @param {{urlFor(chapter: object, next?: string): string|null}} parts.openings
   * @param {(url: string) => void} parts.navigate  loads another page
   * @param {() => string} [parts.search]  the page's query string
   * @param {() => void} [parts.forget]  drops what the browser session remembers of an earlier run (the
   *   barricades it cleared): a chapter chosen in the menu is a new game
   */
  constructor({ currentLevel, tickets, openings, navigate, search = () => globalThis.location?.search ?? '', forget = () => {} }) {
    this.currentLevel = currentLevel;
    this.tickets = tickets;
    this.openings = openings;
    this.navigate = navigate;
    this.search = search;
    this.forget = forget;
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
    // A new game: a barricade cleared in an earlier run (「回到主畫面」 from chapter 3) must stand again.
    this.forget();
    const here = chapter.level === this.currentLevel;
    const levelSearch = ChapterLauncher.levelSearch(this.search(), chapter.level);
    // The cutscene page is told where the chapter is, with this page's lasting options.
    const opening = this.openings.urlFor(chapter, 'index.html' + levelSearch);
    if (!opening && here) {
      start();
      return 'started';
    }
    const remembered = this.tickets.issue(chapter.level);
    if (opening && remembered) {
      this.navigate(opening);
      return 'opening';
    }
    // No ticket could be kept (storage is blocked): the page after a cutscene would open on the
    // menu again and the chapter would never begin. The cutscene is left out instead.
    if (here) {
      start();
      return 'started';
    }
    this.navigate(levelSearch);
    return 'level';
  }

  /**
   * Goes straight to the chapter's first level with no cutscene page in between, for a player who
   * has just seen the chapter's cutscene on this page (ChapterAdvance). The ticket is issued first,
   * so the page that loads knows the player arrives by a chapter change.
   * @param {{level: string}} chapter
   * @returns {'level'}
   */
  enter(chapter) {
    this.tickets.issue(chapter.level);
    this.navigate(ChapterLauncher.levelSearch(this.search(), chapter.level));
    return 'level';
  }
}
