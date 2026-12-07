import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';
import { TargetHint } from '../../game/objectives/TargetHint.js';

/**
 * One quiet line at the top: what the game is waiting for
 * (the facts the player looks up now and then; moments are announced by EventCard).
 */
export class StatusLine extends HudWidget {
  static #hint = new TargetHint();

  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'status', { holdSeconds: 4 });
    this.i18n = i18n;
    this._text = '';
    this._lastStatus = null;
    this._unsubscribe.push(i18n.onChange(() => {
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  sync(status) {
    this._lastStatus = status;
    const text = StatusLine.describe(status, this.i18n);
    if (text === this._text) return;
    this._text = text;
    this.el.textContent = text;
    this.attention.poke();
  }

  /** The line for a status, as plain text. During play it is the level's goal line, or nothing: the zombie count is never shown. */
  static describe(status, i18n = I18n.default) {
    if (status.continues) return ''; // the next chapter's cutscene is on its way: nothing to restart, no goal left
    if (status.canRestart) return i18n.t('status.restart');
    if (status.state === 'lobby') return i18n.t('status.lobby');
    if (status.state === 'wave-break') return i18n.t('status.waveBreak', { seconds: status.breakSeconds });
    if (!status.statusLine) return '';
    const target = status.target;
    // Standing in the place itself, the line alone is enough: the prompt for the key takes over.
    if (!target || Math.hypot(target.x - status.x, target.z - status.z) <= target.r) return i18n.t(status.statusLine);
    return StatusLine.#hint.measure(status, target).text((key, params) => i18n.t(key, params), status.statusLine);
  }
}
