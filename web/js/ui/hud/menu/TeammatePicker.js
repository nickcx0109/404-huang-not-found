import { SettingChoicePicker } from './SettingChoicePicker.js';
import { I18n } from '../../../i18n/I18n.js';

/** Three toggle buttons on the solo setup screen: how many AI teammates (0, 1 or 2) the single-player run brings (G70). */
export class TeammatePicker extends SettingChoicePicker {
  static COUNTS = Object.freeze([0, 1, 2]);

  /** @param {Document} doc  @param {Settings} settings  @param {{i18n?: I18n}} [options] */
  constructor(doc, settings, { i18n = I18n.default } = {}) {
    super(doc, settings, {
      key: 'aiTeammates', values: TeammatePicker.COUNTS, labelKey: 'solo.teammates.label',
      valueKey: count => 'solo.teammates.' + count, noteKey: () => 'solo.teammates.note',
    }, { i18n });
  }
}
