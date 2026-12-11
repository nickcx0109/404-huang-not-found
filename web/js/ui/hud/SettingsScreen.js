import { MenuScreen } from './MenuScreen.js';
import { SENSITIVITY } from '../../core/Settings.js';
import { TabStrip } from './menu/TabStrip.js';
import { ControlsSheet } from './menu/ControlsSheet.js';
import { NameRow } from './menu/NameRow.js';
import { SensitivityScale } from './logic/SensitivityScale.js';
import { I18n } from '../../i18n/I18n.js';

/** The pages of the settings, in order; each row below names the one it belongs to. */
const TABS = Object.freeze([
  { id: 'general', labelKey: 'settings.tab.general' },
  { id: 'controls', labelKey: 'settings.tab.controls' },
  { id: 'audio', labelKey: 'settings.tab.audio' },
  { id: 'video', labelKey: 'settings.tab.video' },
]);

/**
 * Settings in four pages (一般、操作、音訊、畫面) under one TabStrip. Every control writes its
 * setting at once and follows the setting when it changes elsewhere. Used by the main menu and
 * by the pause screen. Given a PlayerProfile, the 一般 page also renames the player.
 */
export class SettingsScreen extends MenuScreen {
  constructor(doc, back, settings, qualityOverride = null, { i18n = I18n.default, profile = null } = {}) {
    super(doc, i18n.t('settings.title'));
    this.i18n = i18n;
    this.settings = settings;
    this.el.classList.add('hud-settings-panel');
    this.tabs = new TabStrip(doc, TABS, { i18n });
    this.el.appendChild(this.tabs.el);
    const fields = this.part('div', 'hud-settings-fields');
    for (const id of this.tabs.ids) fields.appendChild(this.tabs.panel(id));
    /** The page the rows that follow are put on. */
    let page = this.tabs.panel('general');

    this._labels = [];
    const row = (titleKey, tag) => {
      const label = this.part('label', 'hud-settings-row', page);
      const span = this.part('span', 'hud-settings-label', label);
      span.textContent = i18n.t(titleKey);
      this._labels.push({ span, key: titleKey });
      return this.part(tag, 'hud-settings-control', label);
    };

    const bind = (key, input, event, read, display) => {
      const update = value => display(input, value);
      update(settings.get(key));
      input.addEventListener(event, () => settings.set(key, read(input)));
      this._unsubscribe.push(settings.onChange(key, update));
    };

    const range = (key, titleKey, limits, format) => {
      const input = row(titleKey, 'input');
      input.type = 'range';
      Object.assign(input, limits);
      const output = this.part('span', 'hud-settings-value', input.parentElement);
      output.setAttribute('aria-hidden', 'true');
      bind(key, input, 'input', control => control.valueAsNumber, (control, value) => {
        control.value = value;
        control.setAttribute('aria-valuetext', format(value));
        output.textContent = format(value);
      });
    };

    this.nameRow = profile ? new NameRow(doc, profile, { i18n }).mount(page) : null;

    // Language setting
    const language = row('settings.language', 'select');
    this._langOptions = [];
    for (const [value, key] of [['zh-TW', 'settings.language.zh-TW'], ['en', 'settings.language.en']]) {
      const option = this.part('option', '', language);
      option.value = value;
      option.textContent = i18n.t(key);
      this._langOptions.push({ option, key });
    }
    bind('language', language, 'change', control => control.value,
      (control, value) => { control.value = value; });

    page = this.tabs.panel('controls');
    // Shown as a multiple of the default (1.00×); the stored value stays the raw one.
    const scale = new SensitivityScale();
    range('sensitivity', 'settings.sensitivity', SENSITIVITY, value => scale.format(value));

    const invert = row('settings.invertY', 'input');
    invert.type = 'checkbox';
    bind('invertY', invert, 'change', control => control.checked,
      (control, value) => { control.checked = value; });
    this.controlsSheet = new ControlsSheet(doc, undefined, { i18n });
    page.appendChild(this.controlsSheet.el);

    page = this.tabs.panel('audio');
    const volume = { min: 0, max: 1, step: 0.01 };
    const percent = value => Math.round(value * 100) + '%';
    range('masterVolume', 'settings.masterVolume', volume, percent);
    range('effectsVolume', 'settings.effectsVolume', volume, percent);
    range('musicVolume', 'settings.musicVolume', volume, percent);

    page = this.tabs.panel('video');
    const quality = row('settings.quality', 'select');
    this._qualityOptions = [];
    for (const [value, key] of [['auto', 'settings.quality.auto'], ['high', 'settings.quality.high'], ['low', 'settings.quality.low']]) {
      const option = this.part('option', '', quality);
      option.value = value;
      option.textContent = i18n.t(key);
      this._qualityOptions.push({ option, key });
    }
    bind('quality', quality, 'change', control => control.value,
      (control, value) => { control.value = value; });

    this.noteEl = null;
    if (qualityOverride !== null) {
      this.noteEl = this.part('p', 'hud-settings-note', page);
      this.noteEl.textContent = i18n.t('settings.qualityOverrideNote');
    }

    this.backButton = this.addButton(i18n.t('settings.back'), back);

    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  retranslate() {
    this.setTitle(this.i18n.t('settings.title'));
    this.tabs.retranslate();
    this.controlsSheet.retranslate();
    this.nameRow?.retranslate();
    for (const { span, key } of this._labels) {
      span.textContent = this.i18n.t(key);
    }
    for (const { option, key } of this._langOptions) {
      option.textContent = this.i18n.t(key);
    }
    for (const { option, key } of this._qualityOptions) {
      option.textContent = this.i18n.t(key);
    }
    if (this.noteEl) {
      this.noteEl.textContent = this.i18n.t('settings.qualityOverrideNote');
    }
    if (this.backButton) {
      this.backButton.textContent = this.i18n.t('settings.back');
    }
  }

  dispose() {
    this.tabs.dispose();
    this.controlsSheet.dispose();
    this.nameRow?.dispose();
    super.dispose();
  }
}
