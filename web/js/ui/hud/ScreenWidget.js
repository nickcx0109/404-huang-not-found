import { HudWidget } from './HudWidget.js';
import { FocusRing } from './menu/FocusRing.js';
import { I18n } from '../../i18n/I18n.js';

export class ScreenWidget extends HudWidget {
  constructor(doc, name, command = null, { i18n = I18n.default } = {}) {
    super(doc, name);
    this.i18n = i18n;
    this.el.className += ' hud-screen';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.command = command;
    this.panel = this.part('div', 'hud-screen-panel');
    this.title = this.part('h1', 'hud-screen-title', this.panel);
    this.summary = this.part('p', 'hud-screen-summary', this.panel);
    this.hint = this.part('p', 'hud-screen-hint', this.panel);
    this.button = this.part('button', 'hud-screen-action', this.panel);
    this.button.type = 'button';
    this.attention.pin(true);
    this._description = '';
    this._lastStatus = null;
    this._unsubscribeScreen = [
      this.i18n.onChange(() => {
        this._description = '';
        if (this._lastStatus) this.sync(this._lastStatus);
      }),
    ];
    // While the screen shows, Tab and the arrow keys walk its controls and stay inside it.
    this._onKey = event => {
      if (this.el.hidden || event.isComposing) return;
      const step = FocusRing.stepFor(event);
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      FocusRing.move(this.el, this.doc, step);
    };
    doc.addEventListener?.('keydown', this._onKey, true);
  }

  /** Puts the focus where a player who just got this screen should start; the main button by default. */
  focusFirst() {
    this.button.focus?.({ preventScroll: true });
  }

  bind(events) {
    if (this.command) this.button.onclick = () => events.emit(this.command);
  }

  get blocksStart() { return !this.el.hidden; }

  static describe(status, i18n = I18n.default) { return null; }

  /** What this screen says for a status, or null to stay hidden. A screen that knows more than the status overrides it. */
  describe(status) {
    return this.constructor.describe(status, this.i18n);
  }

  sync(status) {
    this._lastStatus = status;
    const description = this.describe(status);
    const wasHidden = this.el.hidden;
    this.el.hidden = description === null;
    if (!description) return;
    const text = JSON.stringify(description);
    if (text !== this._description) {
      this._description = text;
      this.title.textContent = description.title;
      this.summary.textContent = description.summary;
      this.hint.textContent = description.hint;
      this.button.textContent = description.action;
      this.el.setAttribute('aria-label', description.title);
    }
    if (wasHidden) this.focusFirst();
  }

  dispose() {
    this.doc.removeEventListener?.('keydown', this._onKey, true);
    for (const unsub of this._unsubscribeScreen) unsub?.();
    this.button.onclick = null;
    super.dispose();
  }
}
