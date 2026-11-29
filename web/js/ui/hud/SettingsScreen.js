import { MenuScreen } from './MenuScreen.js';

export class SettingsScreen extends MenuScreen {
  constructor(doc, back) {
    super(doc, '設定');
    this.part('p', 'hud-screen-summary').textContent = '即將推出';
    this.addButton('返回', back);
  }
}
