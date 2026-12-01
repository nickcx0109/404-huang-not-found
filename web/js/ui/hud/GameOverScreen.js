import { ResultScreen } from './ResultScreen.js';
import { I18n } from '../../i18n/I18n.js';

export class GameOverScreen extends ResultScreen {
  constructor(doc, options) { super(doc, 'game-over-screen', options); }

  static describe(status, i18n = I18n.default) {
    return status.state === 'game-over' ? this.result(i18n.t('result.gameOver'), status, i18n) : null;
  }
}
