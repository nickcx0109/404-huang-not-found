import { I18n } from '../../../i18n/I18n.js';

/**
 * What the pause screen offers besides resume and settings, and what it says.
 * The default adds nothing and reads 「遊戲開始／進入遊戲」 before the player has played, then 「暫停／繼續遊戲」.
 */
export class PauseMenu {
  /** @returns {PauseEntry[]} */
  entries() { return []; }

  /** i18n key of a line of note under the title, or null. */
  get noteKey() { return null; }

  /** i18n key of the note for this HUD status (G74): the fixed one unless a menu's note depends on the game. */
  noteFor(status) { return this.noteKey; }

  describe(entered, i18n = I18n.default) {
    return entered
      ? { title: i18n.t('pause.title'), resume: i18n.t('pause.resume') }
      : { title: i18n.t('pause.readyTitle'), resume: i18n.t('pause.enter') };
  }
}
