/**
 * The cutscene between two chapters, played on the page the player just won on (not on cutscene.html).
 * A chapter names its cutscene as `opening` (chapters.js); it is played only when ChapterOpenings
 * found the script on the server, otherwise there is nothing to show and play() resolves at once.
 * The cutscene player itself is injected, so this stays testable without a page.
 */
export class ChapterIntermission {
  /**
   * @param {object} parts
   * @param {{has(chapter: object): boolean}} parts.openings  a ChapterOpenings
   * @param {(id: string) => Promise<string>} parts.player  plays a cutscene, resolves how it ended (playCutscene)
   */
  constructor({ openings, player }) {
    this.openings = openings;
    this.player = player;
  }

  /** The cutscene of the browser: loaded only when a chapter change really needs it. */
  static inPage(openings) {
    return new ChapterIntermission({
      openings,
      player: async id => (await import('../cutscenes/playCutscene.js')).playCutscene(id),
    });
  }

  /** @returns {Promise<string>} how it ended ('ended', 'skipped', ...), or 'none' when the chapter has no cutscene to show; never rejects */
  async play(chapter) {
    if (!chapter?.opening || !this.openings.has(chapter)) return 'none';
    try {
      return await this.player(chapter.opening);
    } catch (error) {
      console.warn('[cutscene] ' + error.message);
      return 'error';
    }
  }
}
