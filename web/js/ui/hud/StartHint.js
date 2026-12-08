import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The start of a run that has no start screen: the game is already on screen, and the browser only needs one click or
 * key press before it gives the game the mouse (the page takes that press itself, see ChapterStart). Until then this
 * is one small, dim line low on the screen; the plain 「CLICK TO START」 layer and the status line's own
 * 「點一下開始」 stay away. It takes no click itself and covers nothing.
 */
export class StartHint extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'start-hint');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this._lastStatus = null;
    this._unsubscribe.push(i18n.onChange(() => {
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  /** The line while the run waits for its first press, else ''. */
  static describe(status, i18n = I18n.default) {
    return status.state === 'lobby' ? i18n.t('corner.start') : '';
  }

  /** While it shows, the plain 「CLICK TO START」 layer stays away (SurvivalHud.setStartVisible). */
  get blocksStart() {
    return !this.el.hidden;
  }

  sync(status) {
    this._lastStatus = status;
    const text = StartHint.describe(status, this.i18n);
    this.el.hidden = text === '';
    if (this.el.textContent !== text) this.el.textContent = text;
  }
}
