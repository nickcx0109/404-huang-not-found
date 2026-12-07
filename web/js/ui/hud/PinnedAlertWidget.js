import { HudWidget } from './HudWidget.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Upper middle, under the event card: one line per teammate a zombie (the Pouncer) holds to the
 * ground, e.g. 「BO被撲倒了！快支援他」, so the rest of the team knows who to shoot free. A line goes away
 * when that teammate is freed or lies down (the team panel's DOWN state takes over). Your own pin is
 * not here: the health widget already says it. The names come from PlayerStatus.pinnedMates, so it
 * works the same online and in a single-player game (where the list is simply empty).
 */
export class PinnedAlertWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default } = {}) {
    super(doc, 'pinned-alert');
    this.i18n = i18n;
    this.attention.pin(true);
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    /** Line nodes, reused; only the first `names.length` are shown. */
    this.lines = [];
    /** The names last drawn, in order. */
    this.names = [];
    this._unsubscribe.push(i18n.onChange(() => this._draw()));
  }

  sync(status) {
    const names = status.pinnedMates ?? [];
    if (this._same(names)) return;
    this.names.length = names.length;
    for (let index = 0; index < names.length; index++) this.names[index] = names[index];
    this._draw();
    this.attention.poke();
  }

  _same(names) {
    if (names.length !== this.names.length) return false;
    for (let index = 0; index < names.length; index++) {
      if (names[index] !== this.names[index]) return false;
    }
    return true;
  }

  _draw() {
    while (this.lines.length < this.names.length) {
      this.lines.push(this.part('div', 'hud-pinned-alert__line hud-down'));
    }
    for (let index = 0; index < this.lines.length; index++) {
      const line = this.lines[index];
      const name = this.names[index];
      line.hidden = name === undefined;
      line.textContent = name === undefined ? '' : this.i18n.t('health.pinnedMate', { name });
    }
    this.el.hidden = this.names.length === 0;
  }
}
