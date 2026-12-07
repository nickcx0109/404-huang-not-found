import { SettingChoicePicker } from './SettingChoicePicker.js';
import { I18n } from '../../../i18n/I18n.js';

/**
 * Three toggle buttons: how well the AI teammates play; the note says what each level means. On the solo setup screen
 * it writes Settings.aiSkill (G74); in the online team room it is given a RoomSkillChoice instead (G80).
 */
export class SkillPicker extends SettingChoicePicker {
  /** SkillProfile names, easiest first. */
  static LEVELS = Object.freeze(['novice', 'normal', 'expert']);

  /** @param {Document} doc  @param {Settings|{get(key: string), set(key: string, value)}} settings  @param {{i18n?: I18n}} [options] */
  constructor(doc, settings, { i18n = I18n.default } = {}) {
    super(doc, settings, {
      key: 'aiSkill', values: SkillPicker.LEVELS, labelKey: 'solo.skill.label',
      valueKey: level => 'solo.skill.' + level, noteKey: level => 'solo.skill.note.' + level,
    }, { i18n });
  }
}
