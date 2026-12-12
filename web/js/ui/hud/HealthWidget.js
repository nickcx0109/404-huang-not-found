import { EVENTS } from '../../game/events.js';
import { HudWidget } from './HudWidget.js';
import { HealthMeter } from './logic/HealthMeter.js';
import { BrushStroke } from './logic/BrushStroke.js';
import { HeroPortrait } from './menu/HeroPortrait.js';
import { HERO_APPEARANCES } from '../../play/heroAppearances.js';
import { I18n } from '../../i18n/I18n.js';

const HIT_FLASH_SECONDS = 0.22;

/**
 * Your health, bottom left under your teammates: a number and one brush stroke.
 * When hurt the stroke drops at once and leaves a dark red piece behind that drains away;
 * below the low-health threshold the number turns red and throbs.
 * While you are down a line above it says so in words, next to the same mark teammates get; while a zombie
 * holds you to the ground a line says that, and a teammate has to shoot it off.
 * Online, the face of the hero you picked stands beside the number, as it does for teammates.
 */
export class HealthWidget extends HudWidget {
  constructor(doc, { meter = new HealthMeter(), stroke = new BrushStroke({ width: 250, height: 27, seed: 23 }), i18n = I18n.default } = {}) {
    super(doc, 'health', { holdSeconds: 4 });
    this.meter = meter;
    this.i18n = i18n;
    this.downLine = this.part('div', 'hud-health__down hud-down');
    this.downLine.hidden = true;
    this.downLine.textContent = i18n.t('health.down');
    this.helpLine = this.part('div', 'hud-health__help');
    this.helpLine.hidden = true;
    this.helpLine.textContent = i18n.t('health.shoutHelp');
    this._down = false;
    // While a zombie holds you to the ground: the other line the widget can show above the number.
    this.pinLine = this.part('div', 'hud-health__pin hud-down');
    this.pinLine.hidden = true;
    this.pinLine.textContent = i18n.t('health.pinned');
    this._pinned = false;
    this.face = this.part('span', 'hud-health__face');
    this.face.setAttribute('aria-hidden', 'true');
    this.face.hidden = true;
    this._hero = null;
    this._unsubscribe.push(i18n.onChange(() => {
      this.downLine.textContent = this.i18n.t('health.down');
      this.helpLine.textContent = this.i18n.t('health.shoutHelp');
      this.pinLine.textContent = this.i18n.t('health.pinned');
    }));
    this.number = this.part('div', 'hud-health__num hud-num');
    const shadow = this.part('div', 'hud-health__stroke');
    this.bar = this.part('div', 'hud-health__bar', shadow);
    this.bar.style.setProperty('--brush', stroke.toCssUrl());
    this.part('i', 'hud-health__ghost', this.bar);
    this.trail = this.part('i', 'hud-health__trail', this.bar);
    this.fill = this.part('i', 'hud-health__fill', this.bar);
  }

  bind(events, playerId) {
    // The event carries the new health, so the bar reacts in the same moment as the hit.
    this.listen(events, EVENTS.ENTITY_DAMAGED, detail => {
      if (detail.entity.id === playerId) this.show(detail.health, this.meter.max);
    });
  }

  sync(status) {
    this.show(status.health, status.maxHealth);
    const down = Boolean(status.down);
    if (down !== this._down) {
      this._down = down;
      this.downLine.hidden = !down;
      this.el.classList.toggle('is-down', down);
      this.attention.poke();
    }
    this.helpLine.hidden = !down || !status.canMove;
    const pinned = Boolean(status.pinned) && !down;
    if (pinned !== this._pinned) {
      this._pinned = pinned;
      this.pinLine.hidden = !pinned;
      this.el.classList.toggle('is-pinned', pinned);
      this.attention.poke();
    }
    // Being down or pinned must stay on screen; low health pins the widget as well (show()).
    if (down || pinned) this.attention.pin(true);
    const hero = status.hero ?? null;
    if (hero !== this._hero) {
      this._hero = hero;
      const look = HERO_APPEARANCES.find(candidate => candidate.id === hero) ?? null;
      HeroPortrait.draw(this.face, look, { crop: 'head' });
      this.face.hidden = !look;
      this.el.classList.toggle('has-hero', Boolean(look));
    }
  }

  show(health, max) {
    const change = this.meter.set(health, max);
    if (change === 'same') return;
    const scale = 'scaleX(' + this.meter.ratio.toFixed(4) + ')';
    const text = String(this.meter.shown);
    this.number.textContent = text;
    this.number.setAttribute('data-value', text);
    // Healing (or the first draw) moves the dark red piece at once; only a hit leaves it behind.
    this.el.classList.toggle('is-rising', change !== 'hurt');
    this.fill.style.transform = scale;
    this.trail.style.transform = scale;
    this.el.classList.toggle('is-low', this.meter.low);
    this.attention.pin(this.meter.low);
    this.attention.poke();
    if (change === 'hurt') this.flash('is-hit', HIT_FLASH_SECONDS);
  }
}
