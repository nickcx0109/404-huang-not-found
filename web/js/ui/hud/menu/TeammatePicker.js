import { I18n } from '../../../i18n/I18n.js';

/** Three toggle buttons on the solo setup screen: how many AI teammates (0, 1 or 2) the single-player run brings (G70). */
export class TeammatePicker {
  static COUNTS = Object.freeze([0, 1, 2]);

  /** @param {Document} doc  @param {Settings} settings  @param {{i18n?: I18n}} [options] */
  constructor(doc, settings, { i18n = I18n.default } = {}) {
    this.settings = settings;
    this.i18n = i18n;
    this.el = doc.createElement('div');
    this.el.className = 'hud-net-chapters';
    this.el.setAttribute('role', 'group');
    this.label = doc.createElement('p');
    this.label.className = 'hud-net-field-label';
    this.el.appendChild(this.label);
    this.buttons = new Map();
    for (const count of TeammatePicker.COUNTS) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'hud-net-chapter';
      button.onclick = () => this.choose(count);
      this.el.appendChild(button);
      this.buttons.set(count, button);
    }
    this.note = doc.createElement('p');
    this.note.className = 'hud-net-note';
    this.el.appendChild(this.note);
    this.retranslate();
    this.refresh();
  }

  choose(count) {
    const chosen = this.settings.set('aiTeammates', count);
    this.refresh();
    return chosen;
  }

  refresh() {
    const selected = this.settings.get('aiTeammates');
    for (const [count, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(count === selected));
      button.classList.toggle('is-selected', count === selected);
    }
  }

  retranslate() {
    const text = this.i18n.t('solo.teammates.label');
    this.label.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.note.textContent = this.i18n.t('solo.teammates.note');
    for (const [count, button] of this.buttons) button.textContent = this.i18n.t('solo.teammates.' + count);
  }

  dispose() {
    for (const button of this.buttons.values()) button.onclick = null;
  }
}
