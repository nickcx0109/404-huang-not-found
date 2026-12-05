import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The level's progress bar, top centre where the countdown goes: a small label over a bar with a percentage,
 * e.g. 「破解大門門鎖」 and 42%. It shows only for an objective whose status has a numeric `progress` (a hack);
 * ObjectiveWidget shows the ones with a clock. Hidden otherwise.
 */
export class ObjectiveBarWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'objective-bar');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'progressbar');
    this.el.setAttribute('aria-valuemin', '0');
    this.el.setAttribute('aria-valuemax', '100');
    this.label = this.part('span', 'hud-objective-bar__label');
    const row = this.part('div', 'hud-objective-bar__row');
    const track = this.part('div', 'hud-objective-bar__track', row);
    this.fill = this.part('div', 'hud-objective-bar__fill', track);
    this.percent = this.part('b', 'hud-objective-bar__percent hud-num', row);
    this._text = null;
  }

  sync(status) {
    const parts = ObjectiveBarWidget.parts(status, this.i18n);
    const text = parts ? parts.label + ' ' + parts.percent + '%' : null;
    if (text === this._text) return;
    this._text = text;
    this.el.hidden = parts === null;
    this.el.setAttribute('aria-label', text ?? '');
    this.el.setAttribute('aria-valuenow', String(parts?.percent ?? 0));
    this.label.textContent = parts?.label ?? '';
    this.percent.textContent = parts ? parts.percent + '%' : '';
    this.fill.style.transform = 'scaleX(' + (parts ? parts.percent / 100 : 0) + ')';
    this.el.classList.toggle('is-done', parts?.percent === 100);
  }

  /** The label and the whole-number percentage, or null when nothing is shown (no progress, or not in a run). */
  static parts(status, i18n = I18n.default) {
    const objective = status.objective;
    if (!objective || !Number.isFinite(objective.progress)) return null;
    if (status.state !== 'playing' && status.state !== 'wave-break') return null;
    return { label: i18n.t(objective.label), percent: Math.floor(Math.min(1, Math.max(0, objective.progress)) * 100 + 1e-6) };
  }
}
