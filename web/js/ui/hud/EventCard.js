import { EVENTS } from '../../game/events.js';
import { HudWidget } from './HudWidget.js';
import { CardQueue } from './logic/CardQueue.js';
import { I18n } from '../../i18n/I18n.js';

const CLEARED = Symbol('card.clear');
const DIED = Symbol('card.died');
const ZONE_SAFE = Symbol('card.zoneSafe');

/**
 * Event card, upper middle: a few words scrawled across the picture ("CLEAR"), held for two seconds,
 * then faded out. Cleared waves and game over are announced here; anything else can emit EVENTS.ANNOUNCED { text }.
 */
export class EventCard extends HudWidget {
  constructor(doc, { queue = new CardQueue(), i18n = I18n.default } = {}) {
    super(doc, 'card');
    this.queue = queue;
    this.i18n = i18n;
    this.text = this.part('div', 'hud-card__text');
    this._text = null;
    this._phase = null;
    this._unsubscribe.push(i18n.onChange(() => this.advance(0)));
  }

  bind(events) {
    this.listen(events, EVENTS.WAVE_CLEARED, () => this.queue.push(CLEARED));
    this.listen(events, EVENTS.ZONE_CLEARED, () => this.queue.push(ZONE_SAFE));
    this.listen(events, EVENTS.GAME_OVER, () => this.queue.push(DIED, { sticky: true }));
    this.listen(events, EVENTS.ANNOUNCED, detail => this.queue.push(String(detail.text)));
  }

  advance(dt) {
    this.queue.update(dt);
    const { text: message, phase } = this.queue;
    const text = typeof message === 'symbol' ? this.i18n.t(message.description) : message;
    if (text !== this._text) {
      this._text = text;
      if (text !== null) this.text.textContent = text;
    }
    if (phase !== this._phase) {
      this._phase = phase;
      this.el.classList.toggle('is-on', phase === 'hold');
      this.el.classList.toggle('is-fading', phase === 'fade');
    }
  }
}
