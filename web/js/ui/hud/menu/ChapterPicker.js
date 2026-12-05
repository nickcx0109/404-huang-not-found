import { ChapterChoice } from '../logic/ChapterChoice.js';
import { I18n } from '../../../i18n/I18n.js';

/** Three toggle buttons under 「我要開隊」: which chapter the new team plays. The choice itself lives in ChapterChoice. */
export class ChapterPicker {
  /** @param {Document} doc  @param {ChapterChoice} choice  @param {{i18n?: I18n}} [options] */
  constructor(doc, choice, { i18n = I18n.default } = {}) {
    this.choice = choice;
    this.i18n = i18n;
    this.el = doc.createElement('div');
    this.el.className = 'hud-net-chapters';
    this.el.setAttribute('role', 'group');
    this.label = doc.createElement('p');
    this.label.className = 'hud-net-field-label';
    this.el.appendChild(this.label);
    this.buttons = new Map();
    for (const chapter of choice.chapters) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'hud-net-chapter';
      button.onclick = () => this.choose(chapter.id);
      this.el.appendChild(button);
      this.buttons.set(chapter.id, button);
    }
    this.note = doc.createElement('p');
    this.note.className = 'hud-net-note';
    this.el.appendChild(this.note);
    this.retranslate();
    this.refresh();
  }

  choose(id) {
    const chosen = this.choice.choose(id);
    this.refresh();
    return chosen;
  }

  refresh() {
    for (const [id, button] of this.buttons) {
      const selected = this.choice.selected?.id === id;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('is-selected', selected);
    }
  }

  retranslate() {
    const text = this.i18n.t('online.chapter.label');
    this.label.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.note.textContent = this.i18n.t('online.chapter.note');
    for (const chapter of this.choice.chapters) {
      this.buttons.get(chapter.id).textContent = ChapterChoice.label(chapter, this.i18n);
    }
  }

  setDisabled(flag) {
    for (const button of this.buttons.values()) button.disabled = flag;
  }

  dispose() {
    for (const button of this.buttons.values()) button.onclick = null;
  }
}
