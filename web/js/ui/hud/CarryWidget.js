import { HudWidget } from './HudWidget.js';
import { CarryNotice } from './logic/CarryNotice.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * A short line under the top centre count while the player carries something for the objective,
 * e.g. 「背著燃料桶」 with a barrel mark: lifting a barrel takes away the prompt and only slows the
 * walk, so without it players think the pickup failed. It pops in when the barrel is lifted and
 * goes away when the barrel is loaded, blows up or is otherwise gone. What it says comes only from
 * PlayerStatus.carrying (a language key), so it works the same online.
 */
export class CarryWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'carry');
    this.i18n = i18n;
    this.notice = new CarryNotice();
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    this.icon = this.part('i', 'hud-carry__icon');
    this.icon.setAttribute('aria-hidden', 'true');
    this.text = this.part('span', 'hud-carry__text');
    this._unsubscribe.push(i18n.onChange(() => this._draw()));
  }

  sync(status) {
    if (!this.notice.read(status)) return;
    this._draw();
    if (this.notice.appeared) this.flash('is-in', 0.5);
  }

  _draw() {
    const key = this.notice.key;
    const text = key === null ? '' : this.i18n.t(key);
    this.el.hidden = key === null;
    this.el.setAttribute('aria-label', text);
    this.text.textContent = text;
  }
}
