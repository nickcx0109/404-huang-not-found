import { EVENTS } from '../game/events.js';

/**
 * Single player: winning a chapter goes straight on to the next one. On EVENTS.VICTORY what the
 * player carries (health, weapons, rounds) is kept for the next chapter's first level and the
 * ChapterLauncher takes the player there, through that chapter's opening cutscene when it has one
 * (otherwise to its start screen with the chapter's name and goal). Works once; on the last chapter,
 * or a level outside the story, the victory screen stays.
 * Pure logic: the store, the launcher and how to read the player are injected.
 */
export class ChapterAdvance {
  /**
   * @param {object} parts
   * @param {EventBus} parts.events
   * @param {string} parts.level  the level this page shows
   * @param {ChapterProgression} parts.progression
   * @param {{launch(chapter: object, start: () => void): string}} parts.launcher  a ChapterLauncher
   * @param {{save(level: string, state: object): boolean}} parts.store  a CarryOverStore
   * @param {() => object|null} parts.capture  what the player carries (a CarryOverState), or null
   */
  constructor({ events, level, progression, launcher, store, capture }) {
    this.level = level;
    this.progression = progression;
    this.launcher = launcher;
    this.store = store;
    this.capture = capture;
    this.leaving = false;
    this._unsubscribe = events.on(EVENTS.VICTORY, () => this.advance());
  }

  /** True when winning this level leads on to another chapter. */
  get leadsOn() {
    return this.progression.next(this.level) !== null;
  }

  /** @returns {string|null} what the launcher did ('opening' or 'level'), or null when nothing happened */
  advance() {
    if (this.leaving) return null;
    const next = this.progression.next(this.level);
    if (!next) return null;
    this.leaving = true;
    let carried = null;
    try {
      carried = this.capture();
    } catch (error) {
      carried = null; // nothing worth keeping (e.g. no health left): the next chapter starts fresh
    }
    if (carried) this.store.save(next.level, carried);
    return this.launcher.launch(next, () => {});
  }

  dispose() {
    this._unsubscribe?.();
    this._unsubscribe = null;
  }
}
