/**
 * Plays one cutscene when one game event happens, once. It listens to the event bus, holds the game
 * (CutsceneHold) from that moment until the cutscene is over, and lets the player go (`release`,
 * the pointer lock) before it starts. Once played it stays quiet: a restart after dying on the
 * roof does not show the boss intro again. The cutscene player is injected, so this runs in Node.
 */
export class StoryCue {
  #unsubscribe;
  #played = false;

  /**
   * @param {object} parts
   * @param {EventBus} parts.events
   * @param {string} parts.event  the EVENTS name that starts the cutscene
   * @param {string} parts.cutscene  id of the script (`web/assets/cutscenes/<id>.json`)
   * @param {(id: string) => Promise<string>} parts.player  plays it and resolves how it ended (playCutscene)
   * @param {CutsceneHold} parts.hold
   * @param {(detail: object) => boolean} [parts.when]  asked when the event comes; false lets it pass
   * @param {() => void} [parts.release]  called as the cutscene starts (gives the mouse back)
   */
  constructor({ events, event, cutscene, player, hold, when = () => true, release = () => {} }) {
    this.cutscene = cutscene;
    this.player = player;
    this.hold = hold;
    this.when = when;
    this.release = release;
    this.#unsubscribe = events.on(event, detail => { this.fire(detail); });
  }

  /** True once the cutscene has been shown (or skipped). */
  get played() {
    return this.#played;
  }

  /** @returns {Promise<string|null>} how the cutscene ended, or null when it did not play */
  fire(detail) {
    if (this.#played || !this.when(detail)) return Promise.resolve(null);
    this.#played = true;
    return this.hold.run(() => {
      this.release();
      return this.player(this.cutscene);
    });
  }

  dispose() {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
  }
}
