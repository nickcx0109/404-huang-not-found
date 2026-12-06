import { HudWidget } from './HudWidget.js';
import { GaugeMeter } from './logic/GaugeMeter.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * A boss's health, top centre: its name over a long thin bar. Shown while a run is going and the
 * objective has a gauge (PlayerStatus.gauge); hidden otherwise. A hit makes the bar jolt, and in the
 * second phase it turns to the danger colour. The fill moves only by transform: scaleX().
 */
export class BossBarWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'boss');
    this.i18n = i18n;
    this.meter = new GaugeMeter();
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    this.name = this.part('span', 'hud-boss__name');
    this.track = this.part('div', 'hud-boss__track');
    this.fill = this.part('div', 'hud-boss__fill', this.track);
    this._labelKey = null;
    this._ratio = null;
    this._enraged = false;
    this._lastStatus = null;
    this._unsubscribe.push(i18n.onChange(() => {
      this._labelKey = null;
      if (this._lastStatus) this.sync(this._lastStatus);
    }));
  }

  sync(status) {
    this._lastStatus = status;
    const gauge = BossBarWidget.shown(status);
    if (!gauge) {
      if (!this.el.hidden) {
        this.el.hidden = true;
        this.meter.reset();
      }
      return;
    }
    if (this.el.hidden) this.el.hidden = false;
    if (gauge.label !== this._labelKey) {
      this._labelKey = gauge.label;
      const name = this.i18n.t(gauge.label);
      this.name.textContent = name;
      this.el.setAttribute('aria-label', name);
    }
    if (this.meter.set(gauge)) this.flash('is-hit', 0.3);
    if (this.meter.ratio !== this._ratio) {
      this._ratio = this.meter.ratio;
      this.fill.style.transform = 'scaleX(' + this._ratio + ')';
    }
    if (this.meter.enraged !== this._enraged) {
      this._enraged = this.meter.enraged;
      this.el.classList.toggle('is-enraged', this._enraged);
    }
  }

  /** The gauge to draw, or null when the bar is hidden (no gauge, or not in a running game). */
  static shown(status) {
    const gauge = status.gauge;
    if (!gauge || (status.state !== 'playing' && status.state !== 'wave-break')) return null;
    return gauge;
  }
}
