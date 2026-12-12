import { MenuScreen } from './MenuScreen.js';
import { PLAYER_NAME_MAX } from '../../net/PlayerName.js';
import { PlayerProfile } from '../../core/PlayerProfile.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * First-visit profile screen: asks for a player name, validates non-blank input, and hands
 * control to the main menu on confirmation. The profile's serial number is never shown.
 */
export class ProfileScreen extends MenuScreen {
  /**
   * @param {Document} doc
   * @param {PlayerProfile} profile
   * @param {(profile: PlayerProfile) => void} onComplete
   * @param {{i18n?: I18n}} [options]
   */
  constructor(doc, profile, onComplete, { i18n = I18n.default } = {}) {
    super(doc, i18n.t('profile.title'));
    this.el.classList.add('hud-profile-panel');
    this.profile = profile;
    this.i18n = i18n;
    this._onComplete = onComplete;
    this._hasError = false;

    this.promptEl = this.part('p', 'hud-screen-summary');
    this.promptEl.textContent = i18n.t('profile.prompt');

    const form = this.part('div', 'hud-profile-form');
    this.nameInput = this.part('input', 'hud-net-input hud-profile-input', form);
    this.nameInput.type = 'text';
    this.nameInput.maxLength = PLAYER_NAME_MAX;
    this.nameInput.spellcheck = false;
    this.nameInput.placeholder = i18n.t('profile.namePlaceholder');
    this.nameInput.setAttribute('aria-label', i18n.t('profile.namePlaceholder'));
    this.nameInput.value = profile.name;

    this.errorEl = this.part('p', 'hud-net-status is-error', form);
    this.errorEl.setAttribute('aria-live', 'polite');

    this.confirmButton = this.addButton(i18n.t('profile.confirm'), () => this.confirm(), form);

    this.nameInput.addEventListener('input', () => {
      if (this._hasError && PlayerProfile.normalizeName(this.nameInput.value)) {
        this._setError(false);
      }
    });
    this.nameInput.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        this.confirm();
      }
    });
    this.nameInput.addEventListener('keyup', event => event.stopPropagation());

    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  get blocksBack() {
    return !this.profile.hasName;
  }

  enter() {
    this.nameInput.value = this.profile.name;
    this._setError(false);
    super.enter();
  }

  confirm() {
    if (!this.profile.setName(this.nameInput.value)) {
      this._setError(true);
      this.nameInput.focus?.({ preventScroll: true });
      return false;
    }
    this._setError(false);
    this._onComplete?.(this.profile);
    return true;
  }

  retranslate() {
    this.setTitle(this.i18n.t('profile.title'));
    this.promptEl.textContent = this.i18n.t('profile.prompt');
    this.nameInput.placeholder = this.i18n.t('profile.namePlaceholder');
    this.nameInput.setAttribute('aria-label', this.i18n.t('profile.namePlaceholder'));
    this.confirmButton.textContent = this.i18n.t('profile.confirm');
    this.errorEl.textContent = this._hasError ? this.i18n.t('profile.emptyName') : '';
  }

  _setError(show) {
    this._hasError = show;
    this.errorEl.textContent = show ? this.i18n.t('profile.emptyName') : '';
  }

  dispose() {
    this.confirmButton.onclick = null;
    this._onComplete = null;
    super.dispose();
  }
}
