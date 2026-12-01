/**
 * One line of the main menu: a button with a name and a short note under it that says where it leads.
 * The note is looked up as `<labelKey>.note`; an action without one in the table just has no note.
 */
export class MenuEntry {
  /** @param {Document} doc  @param {{labelKey?: string, label?: string, noteKey?: string, activate: () => void}} action */
  constructor(doc, action, i18n) {
    this.action = action;
    this.el = doc.createElement('button');
    this.el.type = 'button';
    this.el.className = 'hud-menu-entry';
    this.label = this._part(doc, 'hud-menu-entry__label');
    this.note = this._part(doc, 'hud-menu-entry__note');
    this.el.onclick = action.activate;
    // The pointer and the keyboard share one highlight: what the mouse is over becomes the focused line.
    this.el.addEventListener?.('pointerenter', () => this.el.focus?.({ preventScroll: true }));
    this.retranslate(i18n);
  }

  /** The words of an entry, as plain text. */
  static describe(action, i18n) {
    const noteKey = action.noteKey ?? (action.labelKey ? action.labelKey + '.note' : null);
    const note = noteKey ? i18n.t(noteKey) : '';
    return {
      label: action.labelKey ? i18n.t(action.labelKey) : action.label ?? '',
      // I18n answers a key it does not know with the key itself.
      note: note === noteKey ? '' : note,
    };
  }

  retranslate(i18n) {
    const text = MenuEntry.describe(this.action, i18n);
    this.label.textContent = text.label;
    this.note.textContent = text.note;
    this.note.hidden = !text.note;
  }

  _part(doc, className) {
    const node = doc.createElement('span');
    node.className = className;
    this.el.appendChild(node);
    return node;
  }

  dispose() {
    this.el.onclick = null;
  }
}
