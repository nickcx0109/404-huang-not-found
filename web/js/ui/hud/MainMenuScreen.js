import { MenuScreen } from './MenuScreen.js';
import { I18n } from '../../i18n/I18n.js';

export class MainMenuScreen extends MenuScreen {
  constructor(doc, actions, { i18n = I18n.default, profile = null } = {}) {
    super(doc, i18n.t('menu.title'));
    this.i18n = i18n;
    this.profile = profile;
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
    this._actionButtons = [];
    for (const action of actions) {
      const label = action.labelKey ? i18n.t(action.labelKey) : action.label;
      const btn = this.addButton(label, action.activate, buttons);
      this._actionButtons.push({ btn, action });
    }
    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  enter() {
    this._updateProfile();
    super.enter();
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
    for (const { btn, action } of this._actionButtons) {
      btn.textContent = action.labelKey ? this.i18n.t(action.labelKey) : action.label;
    }
  }

  _updateProfile() {
    if (!this.profileEl || !this.profile) return;
    const id = this.profile.displayId;
    this.profileEl.hidden = !id;
    const text = id ? this.i18n.t('menu.profileId', { id }) : '';
    if (this.profileEl.textContent !== text) this.profileEl.textContent = text;
  }
}
