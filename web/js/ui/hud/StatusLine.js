import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * One quiet line at the top: what the game is waiting for
 * (the facts the player looks up now and then; moments are announced by EventCard).
 */
export class StatusLine extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'status', { holdSeconds: 4 });
    this.i18n = i18n;
    this._text = '';
    this._lastStatus = null;
    this._unsubscribe = [
      this.i18n.onChange(() => {
        this._text = '';
        if (this._lastStatus) this.sync(this._lastStatus);
      }),
    ];
  }

  sync(status) {
    this._lastStatus = status;
    const text = StatusLine.describe(status, this.i18n);
    if (text === this._text) return;
    this._text = text;
    this.el.textContent = text;
    this.attention.poke();
  }

  /** The line for a status, as plain text. */
  static describe(status, i18n = I18n.default) {
    if (status.canRestart) return i18n.t('status.restart');
    if (status.state === 'lobby') return i18n.t('status.lobby');
    if (status.state === 'wave-break') return i18n.t('status.waveBreak', { seconds: status.breakSeconds });
    return i18n.t('status.enemiesLeft', { enemies: status.enemies });
  }

  dispose() {
    for (const unsub of this._unsubscribe) unsub?.();
    super.dispose();
  }
}
