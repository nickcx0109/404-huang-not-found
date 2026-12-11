import { PLAYER_NAME_MAX } from '../../../net/PlayerName.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * The player's name as one row of the settings: saved when the field is left or Enter is pressed.
 * A blank name is refused, so the saved one comes back into the field with a note saying why.
 */
export class NameRow {
  /**
   * @param {Document} doc
   * @param {import('../../../core/PlayerProfile.js').PlayerProfile} profile
   * @param {{i18n?: I18n}} [options]
   */
  constructor(doc, profile, { i18n = I18n.default } = {}) {
    this.profile = profile;
    this.i18n = i18n;
    this._refused = false;

    const part = (tag, className, parent) => {
      const node = doc.createElement(tag);
      node.className = className;
      parent?.appendChild(node);
      return node;
    };
    this.row = part('label', 'hud-settings-row');
    this.label = part('span', 'hud-settings-label', this.row);
    this.input = part('input', 'hud-settings-control hud-settings-name', this.row);
    this.input.type = 'text';
    this.input.maxLength = PLAYER_NAME_MAX;
    this.input.spellcheck = false;
    this.input.value = profile.name;
    this.error = part('p', 'hud-net-status is-error hud-settings-name-error');
    this.error.setAttribute('aria-live', 'polite');

    this.input.addEventListener('change', () => this.save());
    this.input.addEventListener('input', () => this._refuse(false));
    // What is typed here is not a command to the menu or the game behind it.
    this.input.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        this.save();
      }
    });
    this.input.addEventListener('keyup', event => event.stopPropagation());

    this._unsubscribe = profile.onChange(() => { this.input.value = profile.name; });
    this.retranslate();
  }

  mount(parent) {
    parent.appendChild(this.row);
    parent.appendChild(this.error);
    return this;
  }

  /** @returns {boolean} whether what is in the field became the player's name */
  save() {
    const saved = this.profile.setName(this.input.value);
    this.input.value = this.profile.name;
    this._refuse(!saved);
    return saved;
  }

  retranslate() {
    this.label.textContent = this.i18n.t('settings.name');
    this._refuse(this._refused);
  }

  _refuse(refused) {
    this._refused = refused;
    this.error.textContent = refused ? this.i18n.t('profile.emptyName') : '';
  }

  dispose() {
    this._unsubscribe();
  }
}
