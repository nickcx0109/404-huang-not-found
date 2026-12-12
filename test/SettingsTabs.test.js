import test from 'node:test';
import assert from 'node:assert/strict';
import { SettingsScreen } from '../web/js/ui/hud/SettingsScreen.js';
import { Settings } from '../web/js/core/Settings.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { PlayerProfile } from '../web/js/core/PlayerProfile.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0, tabIndex: 0,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); child.parentElement = node; return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() { node.focused++; },
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode });

test('the settings are split over four pages and the sensitivity shows a multiple', () => {
  const store = new Map();
  const settings = new Settings({ getItem: name => store.get(name) ?? null, setItem: (name, value) => store.set(name, value) });
  const i18n = new I18n();
  const screen = new SettingsScreen(fakeDoc(), () => {}, settings, null, { i18n });
  assert.deepEqual(screen.tabs.ids, ['general', 'controls', 'audio', 'video']);
  const labels = id => screen.tabs.panel(id).children.filter(node => node.tag === 'label').map(row => row.children[0].textContent);
  assert.deepEqual(labels('general'), ['語言']);
  assert.deepEqual(labels('controls'), ['滑鼠靈敏度', '反轉 Y 軸', '右鍵瞄準']);
  assert.deepEqual(labels('audio'), ['主音量', '音效', '音樂']);
  assert.deepEqual(labels('video'), ['畫質']);
  const sensitivity = screen.tabs.panel('controls').children[0];
  const [, slider, value] = sensitivity.children;
  assert.equal(value.textContent, '1.00×');
  assert.equal(slider.attributes['aria-valuetext'], '1.00×');
  settings.set('sensitivity', 0.0044);
  assert.equal(value.textContent, '2.00×');
  assert.equal(settings.get('sensitivity'), 0.0044, 'what is saved is still the raw value the controller uses');
  const [, aimMode] = screen.tabs.panel('controls').children[2].children;
  assert.equal(aimMode.value, 'toggle');
  assert.deepEqual(aimMode.children.map(option => option.textContent), ['點按切換', '按住瞄準']);
  aimMode.value = 'hold';
  aimMode.dispatch('change');
  assert.equal(settings.get('aimMode'), 'hold');
  i18n.setLocale('en');
  assert.deepEqual(screen.tabs.ids.map(id => screen.tabs.button(id).textContent), ['General', 'Controls', 'Audio', 'Video']);
  assert.deepEqual(labels('audio'), ['Master Volume', 'Sound Effects', 'Music']);
  assert.deepEqual(labels('controls'), ['Mouse Sensitivity', 'Invert Y-Axis', 'Right-Click Aim']);
  assert.deepEqual(aimMode.children.map(option => option.textContent), ['Toggle', 'Hold']);

  const overridden = new SettingsScreen(fakeDoc(), () => {}, settings, 'low', { i18n });
  assert.equal(overridden.tabs.panel('video').children.at(-1), overridden.noteEl, 'the note about ?quality= sits with the quality setting');
  const controls = screen.tabs.panel('controls').children;
  assert.equal(controls.at(-1), screen.controlsSheet.el, 'the key sheet closes the controls page');
  assert.equal(controls[0], sensitivity, 'the sensitivity row is still first');
  assert.equal(screen.controlsSheet.el.children[0].textContent, 'Key Bindings');
  screen.dispose();
  overridden.dispose();
});

test('given a profile, the general page renames the player and refuses a blank name', () => {
  const profile = new PlayerProfile(null, { random: () => 0.5 });
  profile.setName('小明');
  const settings = new Settings(null);
  const i18n = new I18n();
  const screen = new SettingsScreen(fakeDoc(), () => {}, settings, null, { i18n, profile });
  const [row, error] = screen.tabs.panel('general').children;
  const [label, input] = row.children;
  assert.equal(label.textContent, '名字');
  assert.equal(input.value, '小明');

  input.value = '  阿華  ';
  input.dispatch('change');
  assert.equal(profile.name, '阿華');
  assert.equal(input.value, '阿華', 'the field shows the name as it was saved');
  assert.equal(error.textContent, '');

  input.value = '   ';
  let prevented = false;
  input.dispatch('keydown', { key: 'Enter', stopPropagation() {}, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(profile.name, '阿華', 'a blank name changes nothing');
  assert.equal(input.value, '阿華');
  assert.equal(error.textContent, i18n.t('profile.emptyName'));
  i18n.setLocale('en');
  assert.equal(label.textContent, 'Name');
  assert.equal(error.textContent, i18n.t('profile.emptyName'));
  screen.dispose();
});
