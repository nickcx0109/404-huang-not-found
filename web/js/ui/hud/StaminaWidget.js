import { HudWidget } from './HudWidget.js';
import { StaminaMeter } from './logic/StaminaMeter.js';

const EXHAUST_FLASH_SECONDS = 0.5;

/**
 * Sprint stamina, a thin bar under your health. It appears while you sprint or the bar is not full,
 * turns red when nearly gone, flashes and stays dim while you are out of breath (walking only),
 * and fades away once it is full again.
 */
export class StaminaWidget extends HudWidget {
  constructor(doc, { meter = new StaminaMeter() } = {}) {
    super(doc, 'stamina', { holdSeconds: 0.6 });
    this.meter = meter;
    this.track = this.part('div', 'hud-stamina__track');
    this.fill = this.part('i', 'hud-stamina__fill', this.track);
    this._tone = 'ok';
  }

  sync(status) {
    const change = this.meter.set(status.stamina ?? 1, status.staminaLocked, status.sprinting);
    if (change !== 'same') this.fill.style.transform = 'scaleX(' + this.meter.ratio.toFixed(3) + ')';
    if (this.meter.tone !== this._tone) {
      this._tone = this.meter.tone;
      this.el.classList.toggle('is-low', this._tone !== 'ok');
      this.el.classList.toggle('is-locked', this._tone === 'locked');
    }
    if (change === 'locked') this.flash('is-exhausted', EXHAUST_FLASH_SECONDS);
    if (change === 'refilled') this.attention.poke();
    this.attention.pin(this.meter.needed);
  }
}
