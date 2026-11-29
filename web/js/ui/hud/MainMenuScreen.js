import { MenuScreen } from './MenuScreen.js';
import { I18n } from '../../i18n/I18n.js';

export class MainMenuScreen extends MenuScreen {
  constructor(doc, actions, { i18n = I18n.default } = {}) {
    super(doc, i18n.t('menu.title'));
    this.i18n = i18n;
    this.goal = this.part('p', 'hud-screen-summary');
    this.goal.textContent = i18n.t('menu.summary');
    this._statusGoal = null;
    const buttons = this.part('div', 'hud-menu-actions');
    this._actionButtons = [];
    for (const action of actions) {
      const label = action.labelKey ? i18n.t(action.labelKey) : action.label;
      const btn = this.addButton(label, action.activate, buttons);
      this._actionButtons.push({ btn, action });
    }
    this._unsubscribe = [
      i18n.onChange(() => this.retranslate()),
    ];
  }

  sync(status) {
    this._statusGoal = status.goal;
    const goal = status.goal ?? this.i18n.t('menu.summary');
    if (this.goal.textContent !== goal) this.goal.textContent = goal;
  }

  retranslate() {
    this.setTitle(this.i18n.t('menu.title'));
    this.goal.textContent = this._statusGoal ?? this.i18n.t('menu.summary');
    for (const { btn, action } of this._actionButtons) {
      btn.textContent = action.labelKey ? this.i18n.t(action.labelKey) : action.label;
    }
  }

  dispose() {
    for (const unsub of this._unsubscribe) unsub?.();
    super.dispose();
  }
}
