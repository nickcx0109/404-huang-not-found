import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/** From this many seconds on the clock is urgent: it turns red and beats. */
export const OBJECTIVE_URGENT_SECONDS = 30;

/**
 * The level's countdown, top centre and the first thing up there: a small label and a large
 * clock, e.g. 「大門開啟倒數」 over 「2:35」. Hidden when the level has none; the status line then
 * takes the top by itself.
 */
export class ObjectiveWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'objective');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'timer');
    this.label = this.part('span', 'hud-objective__label');
    this.clock = this.part('b', 'hud-objective__clock hud-num');
    this._text = null;
  }

  sync(status) {
    const text = ObjectiveWidget.describe(status, this.i18n);
    if (text === this._text) return;
    this._text = text;
    this.el.hidden = text === null;
    this.el.setAttribute('aria-label', text ?? '');
    const parts = ObjectiveWidget.parts(status, this.i18n);
    this.label.textContent = parts?.label ?? '';
    this.clock.textContent = parts?.clock ?? '';
    this.el.classList.toggle('is-urgent', Boolean(parts?.urgent));
  }

  /** The label, the clock and whether time is nearly up, or null when nothing is shown. */
  static parts(status, i18n = I18n.default) {
    const objective = status.objective;
    if (!objective || !Number.isFinite(objective.seconds) || (status.state !== 'playing' && status.state !== 'wave-break')) return null;
    return {
      label: i18n.t(objective.label),
      clock: ObjectiveWidget.clock(objective.seconds),
      urgent: objective.seconds <= OBJECTIVE_URGENT_SECONDS,
    };
  }

  /** The line for a status, or null when nothing is shown (no objective, or not in a run). */
  static describe(status, i18n = I18n.default) {
    const parts = ObjectiveWidget.parts(status, i18n);
    return parts ? parts.label + ' ' + parts.clock : null;
  }

  /** 155 -> "2:35". */
  static clock(seconds) {
    const whole = Math.max(0, Math.ceil(seconds));
    return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
  }
}
