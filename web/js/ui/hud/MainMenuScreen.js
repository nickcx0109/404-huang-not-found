import { MenuScreen } from './MenuScreen.js';

export class MainMenuScreen extends MenuScreen {
  constructor(doc, actions) {
    super(doc, '404 HUANG NOT FOUND');
    this.goal = this.part('p', 'hud-screen-summary');
    const buttons = this.part('div', 'hud-menu-actions');
    for (const { label, activate } of actions) this.addButton(label, activate, buttons);
  }

  sync(status) {
    const goal = status.goal ?? 'SURVIVE THE WAVES';
    if (this.goal.textContent !== goal) this.goal.textContent = goal;
  }
}
