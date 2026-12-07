import { HudWidget } from './HudWidget.js';
import { SquadOrderLine } from './logic/SquadOrderLine.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Bottom middle, a line above the prompt: what the person told the AI teammates (G74b), 「AI 隊友：守在這裡（G 改回跟著我）」
 * for as long as they hold, and 「AI 隊友：跟著我」 for two seconds after; when the AIs do different things (G81) it names
 * each one, 「AI 隊友　AI 1：守在指定地點　AI 2：跟著我」, with ▶ before the one T chose. Added by installGameplay (single
 * player) and by OnlineMode (G79: the snapshots carry each AI seat's order once anyone gave one; a room that never
 * gives an order shows nothing). The words come from SquadOrderLine; this only draws them, and only when they change.
 */
export class SquadOrderWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'squad-order');
    this.i18n = i18n;
    this.line = new SquadOrderLine();
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    this.text = this.part('div', 'hud-squad-order__text');
    this._mates = [];
    this._key = null;
    this._unsubscribe.push(i18n.onChange(() => this._write()));
  }

  sync(status) {
    this._mates = status.mates ?? [];
  }

  advance(dt) {
    const { visible } = this.line.update(this._mates, dt);
    this.attention.pin(visible);
    // From G81 the words can change while the line's key stays (one AI's order), so compare the whole line.
    if (this.line.signature === this._key) return;
    this._key = this.line.signature;
    this.el.hidden = !visible;
    this._write();
  }

  _write() {
    this.text.textContent = this.line.text(this.i18n);
  }
}
