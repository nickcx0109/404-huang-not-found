import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * One short line in the top-left corner with what this level asks of the team, e.g. 「目標：防守直到大門開啟」.
 * The words come from the level's data: its objective names a language key (`cornerGoal`), so no code knows which
 * level says what. It stays up for the whole run, quiet, and is hidden for a level that gives no key and on a page
 * that has no objective at all (online play takes it from the level's own objective data).
 * The top centre keeps the step-by-step status line (StatusLine); this is the goal that does not change.
 */
export class ObjectiveCornerWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'corner-goal');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this._text = '';
    this._lastStatus = null;
    this._unsubscribe.push(i18n.onChange(() => {
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  /** The line for a status, as plain text; '' when the level gives none. */
  static describe(status, i18n = I18n.default) {
    return status.cornerGoal ? i18n.t(status.cornerGoal) : '';
  }

  sync(status) {
    this._lastStatus = status;
    const text = ObjectiveCornerWidget.describe(status, this.i18n);
    if (text === this._text) return;
    this._text = text;
    this.el.hidden = text === '';
    this.el.textContent = text;
  }
}
