import { MenuScreen } from './MenuScreen.js';
import { SENSITIVITY } from '../../core/Settings.js';

export class SettingsScreen extends MenuScreen {
  constructor(doc, back, settings, qualityOverride = null) {
    super(doc, '設定');
    this.el.classList.add('hud-settings-panel');
    const fields = this.part('div', 'hud-settings-fields');
    const row = (title, tag) => {
      const label = this.part('label', 'hud-settings-row', fields);
      this.part('span', 'hud-settings-label', label).textContent = title;
      return this.part(tag, 'hud-settings-control', label);
    };
    const bind = (key, input, event, read, display) => {
      const update = value => display(input, value);
      update(settings.get(key));
      input.addEventListener(event, () => settings.set(key, read(input)));
      this._unsubscribe.push(settings.onChange(key, update));
    };
    const range = (key, title, limits, format) => {
      const input = row(title, 'input');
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
    range('sensitivity', '滑鼠靈敏度', SENSITIVITY, value => value.toFixed(4));
    const invert = row('反轉 Y 軸', 'input');
    invert.type = 'checkbox';
    bind('invertY', invert, 'change', control => control.checked,
      (control, value) => { control.checked = value; });
    const volume = { min: 0, max: 1, step: 0.01 };
    const percent = value => Math.round(value * 100) + '%';
    range('masterVolume', '主音量', volume, percent);
    range('effectsVolume', '音效', volume, percent);
    range('musicVolume', '音樂', volume, percent);
    const quality = row('畫質', 'select');
    for (const [value, label] of [['auto', '自動'], ['high', '高'], ['low', '低']]) {
      const option = this.part('option', '', quality);
      option.value = value;
      option.textContent = label;
    }
    bind('quality', quality, 'change', control => control.value,
      (control, value) => { control.value = value; });
    if (qualityOverride !== null) {
      this.part('p', 'hud-settings-note').textContent = '目前畫質由網址的 quality 參數指定。';
    }
    this.addButton('返回', back);
  }
}
