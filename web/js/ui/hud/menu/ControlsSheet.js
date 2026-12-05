import { ControlsReference } from '../logic/ControlsReference.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * The key binding sheet on the settings' controls page: one row per key, a title above.
 * Display only: nothing in it takes focus. Like TabStrip it is not a HudWidget.
 */
export class ControlsSheet {
  constructor(doc, reference = ControlsReference.standard(), { i18n = I18n.default } = {}) {
    this.doc = doc;
    this.reference = reference;
    this.i18n = i18n;
    this.el = doc.createElement('div');
    this.el.className = 'hud-controls-sheet';
    this.titleEl = this.#node('h2', 'hud-controls-sheet__title', this.el);
    this._rows = reference.rows().map(row => {
      const el = this.#node('div', 'hud-controls-sheet__row', this.el);
      const keys = this.#node('span', 'hud-controls-sheet__keys', el);
      const caps = row.capKeys.map(() => this.#node('kbd', 'hud-key', keys));
      const label = this.#node('span', 'hud-controls-sheet__label', el);
      return { row, caps, label };
    });
    this.retranslate();
  }

  #node(tag, className, parent) {
    const node = this.doc.createElement(tag);
    node.className = className;
    parent.appendChild(node);
    return node;
  }

  retranslate() {
    this.titleEl.textContent = this.i18n.t('settings.controlsSheet');
    for (const { row, caps, label } of this._rows) {
      row.capKeys.forEach((key, index) => { caps[index].textContent = this.i18n.t(key); });
      label.textContent = this.i18n.t(row.labelKey);
    }
  }

  dispose() {
    this._rows = [];
  }
}
