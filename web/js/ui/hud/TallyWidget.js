import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The level's count toward a target, top centre: a small label over large numbers, e.g. 「燃料」
 * over 「3 / 10」. Shown while a run is going and the objective has a tally (Objective.tally);
 * hidden otherwise. It flashes when the count goes up and settles in another colour once full.
 */
export class TallyWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'tally');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    this.label = this.part('span', 'hud-tally__label');
    this.count = this.part('b', 'hud-tally__count hud-num');
    this._text = null;
    this._count = null;
    this._lastStatus = null;
    this._unsubscribe.push(i18n.onChange(() => {
      this._text = null;
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  sync(status) {
    this._lastStatus = status;
    const parts = TallyWidget.parts(status, this.i18n);
    const text = parts ? parts.label + ' ' + parts.count : null;
    if (text === this._text) return;
    this._text = text;
    this.el.hidden = parts === null;
    this.el.setAttribute('aria-label', text ?? '');
    this.label.textContent = parts?.label ?? '';
    this.count.textContent = parts?.count ?? '';
    this.el.classList.toggle('is-done', Boolean(parts?.done));
    const count = parts ? status.tally.count : null;
    if (count !== null && this._count !== null && count > this._count) this.flash('is-up', 0.6);
    this._count = count;
  }

  /** The label, the numbers and whether the target is met, or null when nothing is shown. */
  static parts(status, i18n = I18n.default) {
    const tally = status.tally;
    if (!tally || (status.state !== 'playing' && status.state !== 'wave-break')) return null;
    return {
      label: i18n.t(tally.label),
      count: tally.count + ' / ' + tally.target,
      done: tally.count >= tally.target,
    };
  }

  /** The line for a status, or null when nothing is shown. */
  static describe(status, i18n = I18n.default) {
    const parts = TallyWidget.parts(status, i18n);
    return parts ? parts.label + ' ' + parts.count : null;
  }
}
