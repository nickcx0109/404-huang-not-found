import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

const RUNNING = new Set(['playing', 'wave-break']);

/**
 * Online only: while the server holds the zombies back at the start of a run (snapshot `grace`), a
 * small label over a big number, top centre, also above the 「進入遊戲」 panel. Hidden otherwise.
 */
export class StartCountdownWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'start-countdown');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    this.label = this.part('span', 'hud-start-countdown__label');
    this.count = this.part('b', 'hud-start-countdown__count hud-num');
    this._text = null;
    this._seconds = null;
    this._lastStatus = null;
    this._unsubscribe.push(i18n.onChange(() => {
      this._text = null;
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  sync(status) {
    this._lastStatus = status;
    const parts = StartCountdownWidget.describe(status, this.i18n);
    const text = parts ? parts.aria : null;
    if (text === this._text) return;
    this._text = text;
    this.el.hidden = !parts;
    this.el.setAttribute('aria-label', text ?? '');
    this.label.textContent = parts?.label ?? '';
    this.count.textContent = parts?.count ?? '';
    const seconds = parts ? status.graceSeconds : null;
    if (seconds !== null && this._seconds !== null && seconds < this._seconds) this.flash('is-tick', 0.35);
    this._seconds = seconds;
  }

  /** {label, count, aria} or null: only in a running state with graceSeconds > 0. */
  static describe(status, i18n = I18n.default) {
    const seconds = status.graceSeconds;
    if (!RUNNING.has(status.state) || !(seconds > 0)) return null;
    return { label: i18n.t('grace.label'), count: String(seconds), aria: i18n.t('grace.aria', { seconds }) };
  }
}
