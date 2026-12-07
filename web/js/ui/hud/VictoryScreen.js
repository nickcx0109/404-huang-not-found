import { ResultScreen } from './ResultScreen.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * A won level. The win that finishes the whole story (status.finale) is GameClearScreen's instead, and a win
 * that goes straight on to the next chapter (status.continues, G84) has no result screen at all: its cutscene plays.
 */
export class VictoryScreen extends ResultScreen {
  constructor(doc, options) { super(doc, 'victory-screen', options); }

  static describe(status, i18n = I18n.default) {
    return status.state === 'victory' && status.finale !== true && status.continues !== true ? this.result(i18n.t('result.victory'), status, i18n) : null;
  }
}
