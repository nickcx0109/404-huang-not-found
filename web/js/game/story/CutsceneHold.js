/**
 * Says whether a cutscene is playing over the game. The game mode checks `active` every frame and
 * stands still while it is true, so nothing (enemies, timers, a boss) moves under the cutscene.
 * Counts, so two overlapping cutscenes keep it held until both are over.
 */
export class CutsceneHold {
  #count = 0;

  /** True while at least one `run` is not finished. */
  get active() {
    return this.#count > 0;
  }

  /**
   * Holds from this very call (before the first await) until `task()` settles; never rejects.
   * @param {() => Promise<*>} task
   * @returns {Promise<*>} what the task resolved, or 'error' when it threw
   */
  async run(task) {
    this.#count++;
    try {
      return await task();
    } catch (error) {
      console.warn('[cutscene] ' + error.message);
      return 'error';
    } finally {
      this.#count--;
    }
  }
}
