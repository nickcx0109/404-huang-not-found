import { ChapterChoice } from '../logic/ChapterChoice.js';
import { I18n } from '../../../i18n/I18n.js';

/** Compact run-start selector shared by the online lobby and its retry room. */
export class StartLevelPicker {
  constructor(doc, choice, { i18n = I18n.default } = {}) {
    this.choice = choice;
    this.i18n = i18n;
    this.el = doc.createElement('div');
    this.el.className = 'hud-room-level';
    this.label = doc.createElement('label');
    this.label.className = 'hud-net-field-label';
    this.text = doc.createElement('span');
    this.label.appendChild(this.text);
    this.select = doc.createElement('select');
    this.select.className = 'hud-net-chapter';
    this.label.appendChild(this.select);
    this.el.appendChild(this.label);
    this.options = new Map();
    for (const { level } of choice.catalog.list()) {
      const option = doc.createElement('option');
      option.value = level;
      this.select.appendChild(option);
      this.options.set(level, option);
    }
    this.note = doc.createElement('p');
    this.note.className = 'hud-net-note';
    this.el.appendChild(this.note);
    this.hostNote = doc.createElement('p');
    this.hostNote.className = 'hud-net-note';
    this.el.appendChild(this.hostNote);
    this.select.onchange = () => {
      choice.choose(this.select.value);
      this.select.value = choice.value ?? '';
    };
    this.retranslate();
  }

  retranslate() {
    const label = this.i18n.t('team.startLevel.label');
    this.text.textContent = label;
    this.select.setAttribute('aria-label', label);
    this.note.textContent = this.i18n.t('team.startLevel.note');
    this.hostNote.textContent = this.i18n.t('team.skillHostOnly');
    for (const { level, chapter } of this.choice.catalog.list()) {
      this.options.get(level).textContent = this.i18n.t('team.startLevel.option', {
        chapter: ChapterChoice.label(chapter, this.i18n),
        floor: this.i18n.t(`team.startLevel.${level}`),
      });
    }
  }

  sync(status) {
    this.choice.show(status);
    this.select.value = this.choice.value ?? '';
    this.select.disabled = this.choice.locked;
    this.hostNote.hidden = status.isHost !== false;
  }

  dispose() { this.select.onchange = null; this.choice.handler = null; }
}
