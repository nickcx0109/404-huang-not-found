import { SettingChoicePicker } from './SettingChoicePicker.js';
import { I18n } from '../../../i18n/I18n.js';

/** Three toggle buttons on the solo setup screen: how well the AI teammates play (G74); the note says what each level means. */
export class SkillPicker extends SettingChoicePicker {
  /** SkillProfile names, easiest first. */
  static LEVELS = Object.freeze(['novice', 'normal', 'expert']);

  /** @param {Document} doc  @param {Settings} settings  @param {{i18n?: I18n}} [options] */
  constructor(doc, settings, { i18n = I18n.default } = {}) {
    super(doc, settings, {
      key: 'aiSkill', values: SkillPicker.LEVELS, labelKey: 'solo.skill.label',
      valueKey: level => 'solo.skill.' + level, noteKey: level => 'solo.skill.note.' + level,
    }, { i18n });
  }
}
