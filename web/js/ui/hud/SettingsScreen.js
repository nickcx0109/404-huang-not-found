import { MenuScreen } from './MenuScreen.js';
import { SENSITIVITY } from '../../core/Settings.js';
import { I18n } from '../../i18n/I18n.js';

export class SettingsScreen extends MenuScreen {
  constructor(doc, back, settings, qualityOverride = null, { i18n = I18n.default } = {}) {
    super(doc, i18n.t('settings.title'));
    this.i18n = i18n;
    this.settings = settings;
    this.el.classList.add('hud-settings-panel');
    const fields = this.part('div', 'hud-settings-fields');

    this._labels = [];
    const row = (titleKey, tag) => {
      const label = this.part('label', 'hud-settings-row', fields);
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

    range('sensitivity', 'settings.sensitivity', SENSITIVITY, value => value.toFixed(4));

    const invert = row('settings.invertY', 'input');
    invert.type = 'checkbox';
    bind('invertY', invert, 'change', control => control.checked,
      (control, value) => { control.checked = value; });

    const volume = { min: 0, max: 1, step: 0.01 };
    const percent = value => Math.round(value * 100) + '%';
    range('masterVolume', 'settings.masterVolume', volume, percent);
    range('effectsVolume', 'settings.effectsVolume', volume, percent);
    range('musicVolume', 'settings.musicVolume', volume, percent);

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
      this.noteEl = this.part('p', 'hud-settings-note');
      this.noteEl.textContent = i18n.t('settings.qualityOverrideNote');
    }

    this.backButton = this.addButton(i18n.t('settings.back'), back);

    this._unsubscribe.push(i18n.onChange(() => this.retranslate()));
  }

  retranslate() {
    this.setTitle(this.i18n.t('settings.title'));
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
}
