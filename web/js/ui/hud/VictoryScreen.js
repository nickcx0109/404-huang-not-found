import { ResultScreen } from './ResultScreen.js';
import { I18n } from '../../i18n/I18n.js';

export class VictoryScreen extends ResultScreen {
  constructor(doc, options) { super(doc, 'victory-screen', options); }

  static describe(status, i18n = I18n.default) {
    return status.state === 'victory' ? this.result(i18n.t('result.victory'), status, i18n) : null;
  }
}
