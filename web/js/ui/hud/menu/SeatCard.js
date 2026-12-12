/**
 * One seat of the team room: its number, who sits there and what they are (host, you, ready),
 * or a dashed empty place that says the team waits for someone.
 * It draws a seat record from TeamSeats and knows nothing about the network.
 */
export class SeatCard {
  /** @param {Document} doc  @param {number} slot  1-based seat number (also picks the player colour) */
  constructor(doc, slot) {
    const node = (tag, className, parent) => {
      const child = doc.createElement(tag);
      child.className = className;
      parent?.appendChild(child);
      return child;
    };
    this.el = node('li', 'hud-seat hud-net-player is-slot-' + slot);
    this.number = node('span', 'hud-seat__no', this.el);
    this.number.textContent = String(slot);
    this.number.setAttribute('aria-hidden', 'true');
    this.name = node('span', 'hud-seat__name', this.el);
    const tags = node('span', 'hud-seat__tags', this.el);
    this.host = node('span', 'hud-seat__tag is-host', tags);
    this.you = node('span', 'hud-seat__tag is-you', tags);
    this.ready = node('span', 'hud-seat__tag is-ready', tags);
    this.ready.hidden = true;
    this.bot = node('span', 'hud-seat__tag is-bot', tags);
    this.bot.hidden = true;
    this.removeButton = node('button', 'hud-seat__remove', this.el);
    this.removeButton.type = 'button';
    this.removeButton.hidden = true;
    this._seat = null;
    this._onRemove = null;
    this.removeButton.onclick = () => {
      if (!this.removeButton.hidden && !this.removeButton.disabled && this._seat?.id) {
        this._onRemove?.(this._seat.id);
      }
    };
  }

  /** @param {(id: string) => void} handler  called with the seat's player id when 「移除」 is pressed */
  onRemove(handler) {
    this._onRemove = handler;
  }

  dispose() {
    this.removeButton.onclick = null;
    this._onRemove = null;
  }

  /** The words on a seat, as plain text. */
  static describe(seat, i18n) {
    const taken = seat.state !== 'empty';
    return {
      name: taken ? seat.name : i18n.t('team.seat.empty'),
      host: taken && seat.host ? i18n.t('team.seat.host') : '',
      you: seat.state === 'you' ? i18n.t('team.seat.you') : '',
      ready: taken && seat.ready ? i18n.t('team.seat.ready') : '',
      bot: taken && seat.bot ? i18n.t('team.seat.bot') : '',
    };
  }

  /**
   * @param {{slot: number, state: string, name: string, host: boolean, ready?: boolean, id?: string|null, bot?: boolean}} seat
   * @param {string} label  read by screen readers
   * @param {{showRemove?: boolean, removeDisabled?: boolean}} [options]  whether to show and disable 「移除」
   */
  show(seat, i18n, label, { showRemove = false, removeDisabled = false } = {}) {
    this._seat = seat;
    const text = SeatCard.describe(seat, i18n);
    this.name.textContent = text.name;
    this.host.textContent = text.host;
    this.host.hidden = !text.host;
    this.you.textContent = text.you;
    this.you.hidden = !text.you;
    this.ready.textContent = text.ready;
    this.ready.hidden = !text.ready;
    this.bot.textContent = text.bot;
    this.bot.hidden = !text.bot;
    this.removeButton.hidden = !showRemove;
    this.removeButton.disabled = removeDisabled;
    this.removeButton.textContent = i18n.t('team.removeBot');
    this.removeButton.setAttribute('aria-label', i18n.t('team.removeBotLabel', { name: seat.name }));
    this.el.classList.toggle('is-empty', seat.state === 'empty');
    this.el.classList.toggle('is-you', seat.state === 'you');
    this.el.setAttribute('aria-label', label);
  }
}
