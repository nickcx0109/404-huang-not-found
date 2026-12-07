import { I18n } from '../../../i18n/I18n.js';

/**
 * A row of toggle buttons that writes one Settings key (the solo setup screen's rows): a label, one button per
 * value, and a note under them that can follow the chosen value.
 */
export class SettingChoicePicker {
  /**
   * @param {Document} doc
   * @param {Settings} settings
   * @param {{key: string, values: Array, labelKey: string, valueKey: (value) => string, noteKey: (value) => string}} spec
   *   key: the Settings key; valueKey: the string-table key of a button; noteKey: of the note, given the chosen value
   * @param {{i18n?: I18n}} [options]
   */
  constructor(doc, settings, spec, { i18n = I18n.default } = {}) {
    this.settings = settings;
    this.spec = spec;
    this.i18n = i18n;
    this.el = doc.createElement('div');
    this.el.className = 'hud-net-chapters';
    this.el.setAttribute('role', 'group');
    this.label = doc.createElement('p');
    this.label.className = 'hud-net-field-label';
    this.el.appendChild(this.label);
    this.buttons = new Map();
    for (const value of spec.values) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'hud-net-chapter';
      button.onclick = () => this.choose(value);
      this.el.appendChild(button);
      this.buttons.set(value, button);
    }
    this.note = doc.createElement('p');
    this.note.className = 'hud-net-note';
    this.el.appendChild(this.note);
    this.retranslate();
    this.refresh();
  }

  choose(value) {
    const chosen = this.settings.set(this.spec.key, value);
    this.refresh();
    return chosen;
  }

  refresh() {
    const selected = this.settings.get(this.spec.key);
    for (const [value, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(value === selected));
      button.classList.toggle('is-selected', value === selected);
    }
    this.note.textContent = this.i18n.t(this.spec.noteKey(selected));
  }

  retranslate() {
    const text = this.i18n.t(this.spec.labelKey);
    this.label.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.note.textContent = this.i18n.t(this.spec.noteKey(this.settings.get(this.spec.key)));
    for (const [value, button] of this.buttons) button.textContent = this.i18n.t(this.spec.valueKey(value));
  }

  dispose() {
    for (const button of this.buttons.values()) button.onclick = null;
  }
}
