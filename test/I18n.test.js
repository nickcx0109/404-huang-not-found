import test from 'node:test';
import assert from 'node:assert/strict';
import { I18n } from '../web/js/i18n/I18n.js';
import { Settings } from '../web/js/core/Settings.js';

test('i18n returns translation for active locale', () => {
  const i18n = new I18n({
    locale: 'zh-TW',
    dictionaries: {
      'zh-TW': { 'menu.solo': '單人模式' },
      en: { 'menu.solo': 'Solo Play' },
    },
  });
  assert.equal(i18n.t('menu.solo'), '單人模式');
  assert.equal(i18n.setLocale('en'), true);
  assert.equal(i18n.t('menu.solo'), 'Solo Play');
});

test('i18n falls back to fallback locale when key is missing in active locale', () => {
  const i18n = new I18n({
    locale: 'en',
    fallback: 'zh-TW',
    dictionaries: {
      'zh-TW': { 'common.ok': '確定', 'common.onlyZh': '只有中文' },
      en: { 'common.ok': 'OK' },
    },
  });
  assert.equal(i18n.t('common.ok'), 'OK');
  assert.equal(i18n.t('common.onlyZh'), '只有中文');
});

test('i18n falls back to key when missing in all locales', () => {
  const i18n = new I18n({
    locale: 'en',
    fallback: 'zh-TW',
    dictionaries: {
      'zh-TW': {},
      en: {},
    },
  });
  assert.equal(i18n.t('unknown.key'), 'unknown.key');
});

test('i18n interpolates parameters into string template', () => {
  const i18n = new I18n({
    locale: 'en',
    dictionaries: {
      en: {
        'wave.status': 'WAVE REACHED {wave} / KILLS {kills}',
        'greeting': 'Hello, {name}!',
      },
    },
  });
  assert.equal(i18n.t('wave.status', { wave: 5, kills: 42 }), 'WAVE REACHED 5 / KILLS 42');
  assert.equal(i18n.t('greeting', { name: 'Nick' }), 'Hello, Nick!');
  assert.equal(i18n.t('greeting', {}), 'Hello, {name}!');
});

test('i18n notifies observers on valid locale change and rejects invalid', () => {
  const i18n = new I18n({
    locale: 'zh-TW',
    dictionaries: {
      'zh-TW': {},
      en: {},
    },
  });
  const seen = [];
  const off = i18n.onChange(locale => seen.push(locale));
  assert.equal(i18n.setLocale('zh-TW'), false); // Same locale does not re-trigger
  assert.equal(i18n.setLocale('fr'), false); // Unsupported
  assert.equal(i18n.setLocale('en'), true);
  assert.deepEqual(seen, ['en']);
  off();
  assert.equal(i18n.setLocale('zh-TW'), true);
  assert.deepEqual(seen, ['en']); // Unsubscribed
});

test('i18n binds to Settings and updates on language preference change', () => {
  class MemoryStore {
    constructor(v) { this.v = v; }
    getItem() { return this.v; }
    setItem(k, v) { this.v = v; }
  }
  const settings = new Settings(new MemoryStore(JSON.stringify({ language: 'en' })));
  const i18n = new I18n({
    locale: 'zh-TW',
    dictionaries: {
      'zh-TW': { title: '標題' },
      en: { title: 'Title' },
    },
  });
  const unbind = i18n.bindSettings(settings);
  assert.equal(i18n.locale, 'en');
  assert.equal(i18n.t('title'), 'Title');

  settings.set('language', 'zh-TW');
  assert.equal(i18n.locale, 'zh-TW');
  assert.equal(i18n.t('title'), '標題');

  unbind();
  settings.set('language', 'en');
  assert.equal(i18n.locale, 'zh-TW');
});
