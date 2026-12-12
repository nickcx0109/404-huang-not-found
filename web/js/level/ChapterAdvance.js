import { EVENTS } from '../game/events.js';

/**
 * Single player: winning a chapter goes straight on to the next one. On EVENTS.VICTORY what the
 * player carries (health, weapons, rounds) is kept for the next chapter's first level, the next
 * chapter's cutscene plays on this page (when it has one), and then the ChapterLauncher takes the
 * player into the chapter, which opens with no start screen to click (G42). Works once; on the
 * last chapter, or a level outside the story, the victory screen stays.
 * Pure logic: the store, the launcher, the cutscene and how to read the player are injected.
 */
export class ChapterAdvance {
  /**
   * @param {object} parts
   * @param {EventBus} parts.events
   * @param {string} parts.level  the level this page shows
   * @param {ChapterProgression} parts.progression
   * @param {{enter(chapter: object): string}} parts.launcher  a ChapterLauncher
   * @param {{save(level: string, state: object|null): boolean}} parts.store  a PartyCarryStore; `state` is null
   *   when the person carries nothing
   * @param {() => object|null} parts.capture  what the player carries (a CarryOverState), or null
   * @param {{play(chapter: object): Promise<*>}} [parts.intermission]  shows the chapter's cutscene
   *   and resolves when it is over (also when there is none to show); default: nothing to show
   * @param {{save(level: string): void}} [parts.runStats]  keeps the run's stats for the next chapter (G98), so the
   *   result screens count the whole run; default: nothing kept
   */
  constructor({ events, level, progression, launcher, store, capture, intermission = { play: async () => 'none' },
    runStats = { save: () => {} } }) {
    this.level = level;
    this.runStats = runStats;
    this.progression = progression;
    this.launcher = launcher;
    this.store = store;
    this.capture = capture;
    this.intermission = intermission;
    this.leaving = false;
    this.disposed = false;
    this._unsubscribe = events.on(EVENTS.VICTORY, () => { this.advance(); });
  }

  /** True when winning this level leads on to another chapter. */
  get leadsOn() {
    return this.progression.next(this.level) !== null;
  }

  /** @returns {Promise<string|null>} what the launcher did, or null when nothing happened (last chapter, already leaving, disposed) */
  async advance() {
    if (this.leaving) return null;
    const next = this.progression.next(this.level);
    if (!next) return null;
    this.leaving = true;
    let carried = null;
    try {
      carried = this.capture();
    } catch (error) {
      carried = null; // nothing worth keeping (e.g. a capture that broke): the next chapter starts fresh
    }
    // Saved even when the person carries nothing (down when the chapter was won): the AIs still standing keep theirs.
    this.store.save(next.level, carried ?? null);
    try {
      this.runStats.save(next.level);
    } catch (error) {
      // stats that cannot be kept only mean the next chapter counts from zero
    }
    try {
      await this.intermission.play(next);
    } catch (error) {
      // a cutscene that breaks must not keep the player from the next chapter
    }
    if (this.disposed) return null;
    return this.launcher.enter(next);
  }

  dispose() {
    this.disposed = true;
    this._unsubscribe?.();
    this._unsubscribe = null;
  }
}
