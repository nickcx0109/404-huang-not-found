import { MenuScreen } from './MenuScreen.js';
import { MenuEntry } from './menu/MenuEntry.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * The first screen: the game's name, the level's goal and one MenuEntry per action,
 * all in the left column so the key art on the right stays in view.
 */
export class MainMenuScreen extends MenuScreen {
  /**
   * @param {Document} doc
   * @param {Array<object>} actions  one MenuEntry each
   * @param {{i18n?: I18n, profile?: PlayerProfile|null,
   *   shortcuts?: Array<{sequence: {press(event): boolean, reset(): void}, activate: () => void}>}} [options]
   *   shortcuts: hidden key sequences (SecretKeySequence) and what they open; nothing on screen shows them
   */
  constructor(doc, actions, { i18n = I18n.default, profile = null, shortcuts = [] } = {}) {
    super(doc, i18n.t('menu.title'));
    this.i18n = i18n;
    this.el.classList.add('hud-main-menu');
    // The name is set in two sizes: the number as a stamp, the words under it.
    this.titleEl.textContent = '';
    this.titleCode = this.part('span', 'hud-title-code', this.titleEl);
    this.titleName = this.part('span', 'hud-title-name', this.titleEl);
    this.setTitle(i18n.t('menu.title'));
    this.profile = profile;
    this.shortcuts = shortcuts;
    this.goal = this.part('p', 'hud-screen-summary');
    this.goal.textContent = i18n.t('menu.summary');
    this._statusGoal = null;
    this.profileEl = null;
    if (profile) {
      this.profileEl = this.part('p', 'hud-menu-profile');
      this._updateProfile();
      this._unsubscribe.push(profile.onChange(() => this._updateProfile()));
    }
    const buttons = this.part('div', 'hud-menu-actions');
    this.entries = [];
    for (const action of actions) {
      const entry = new MenuEntry(doc, action, i18n);
      buttons.appendChild(entry.el);
      this.entries.push(entry);
    }
    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  /** The number that opens the name and the words after it; a name without a space is all words. */
  static splitTitle(title) {
    const text = String(title ?? '').trim();
    const cut = text.indexOf(' ');
    return cut < 0 ? { code: '', name: text } : { code: text.slice(0, cut), name: text.slice(cut + 1) };
  }

  setTitle(title) {
    const { code, name } = MainMenuScreen.splitTitle(title);
    this.titleCode.textContent = code;
    this.titleName.textContent = name;
    this.el.setAttribute('aria-label', title);
  }

  enter() {
    this._updateProfile();
    for (const shortcut of this.shortcuts) shortcut.sequence.reset();
    super.enter();
  }

  /** Every key goes past the hidden shortcuts; the one that completes a sequence is taken, the rest walk the menu as usual. */
  onKey(event) {
    // Letters typed into a text field are words, not a shortcut.
    if (event.target?.matches?.('input, textarea, select, [contenteditable]')) return false;
    let taken = false;
    for (const shortcut of this.shortcuts) {
      if (shortcut.sequence.press(event) && !taken) {
        taken = true;
        shortcut.activate();
      }
    }
    return taken;
  }

  sync(status) {
    this._statusGoal = status.goal;
    const goal = this.i18n.t(status.goal ?? 'menu.summary');
    if (this.goal.textContent !== goal) this.goal.textContent = goal;
    this._updateProfile();
  }

  retranslate() {
    this.setTitle(this.i18n.t('menu.title'));
    this.goal.textContent = this.i18n.t(this._statusGoal ?? 'menu.summary');
    this._updateProfile();
    for (const entry of this.entries) entry.retranslate(this.i18n);
  }

  dispose() {
    for (const entry of this.entries) entry.dispose();
    super.dispose();
  }

  _updateProfile() {
    if (!this.profileEl || !this.profile) return;
    const id = this.profile.displayId;
    this.profileEl.hidden = !id;
    const text = id ? this.i18n.t('menu.profileId', { id }) : '';
    if (this.profileEl.textContent !== text) this.profileEl.textContent = text;
  }
}
