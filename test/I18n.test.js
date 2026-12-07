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

test('both string tables have the same keys, the boss fight and game-clear lines included', async () => {
  const { en } = await import('../web/js/i18n/locales/en.js');
  const { zhTW } = await import('../web/js/i18n/locales/zh-TW.js');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zhTW).sort());
  const i18n = new I18n({ locale: 'zh-TW' });
  assert.equal(i18n.t('boss.name'), '巨型殭屍');
  assert.equal(i18n.t('status.boss.approach'), '前往火箭發射台和老黃會合');
  assert.equal(i18n.t('status.boss.fight'), '打倒巨型殭屍');
  assert.equal(i18n.t('result.gameClear'), '全破');
  assert.equal(i18n.t('result.gameClearStory'), '老黃得救了，四人搭上火箭前往火星。');
  assert.equal(i18n.t('result.killSummary', { kills: 7 }), '擊殺 7');
});

test('the AI teammate strings exist in both languages', async () => {
  const { en } = await import('../web/js/i18n/locales/en.js');
  const { zhTW } = await import('../web/js/i18n/locales/zh-TW.js');
  const keys = ['team.addBot', 'team.removeBot', 'team.removeBotLabel', 'team.seat.bot', 'team.botSuffix', 'team.botNote',
    'error.not-bot'];
  for (const table of [en, zhTW]) {
    for (const key of keys) assert.ok(typeof table[key] === 'string' && table[key].length > 0, key);
  }
  assert.equal(zhTW['team.addBot'], '新增 AI 隊友');
  assert.equal(en['team.addBot'], 'Add AI Teammate');
});

test('the solo setup strings exist in both languages', async () => {
  const [{ zhTW }, { en }] = await Promise.all([
    import('../web/js/i18n/locales/zh-TW.js'), import('../web/js/i18n/locales/en.js'),
  ]);
  const keys = ['solo.teammates.label', 'solo.teammates.0', 'solo.teammates.1', 'solo.teammates.2', 'solo.teammates.note'];
  for (const key of keys) {
    assert.ok(typeof zhTW[key] === 'string' && zhTW[key] !== '', 'zh-TW ' + key);
    assert.ok(typeof en[key] === 'string' && en[key] !== '', 'en ' + key);
  }
});

test('the single-player hero, AI skill, squad line and pause-squad strings exist in both languages (G73, G74)', async () => {
  const [{ zhTW }, { en }] = await Promise.all([
    import('../web/js/i18n/locales/zh-TW.js'), import('../web/js/i18n/locales/en.js'),
  ]);
  const keys = ['solo.hero.label', 'solo.hero.note', 'solo.skill.label', 'solo.skill.novice', 'solo.skill.normal',
    'solo.skill.expert', 'solo.skill.note.novice', 'solo.skill.note.normal', 'solo.skill.note.expert', 'solo.squad.one',
    'solo.squad.many', 'pause.squad.join', 'pause.squad.leave', 'pause.squad.blocked'];
  for (const key of keys) {
    assert.ok(typeof zhTW[key] === 'string' && zhTW[key] !== '', 'zh-TW ' + key);
    assert.ok(typeof en[key] === 'string' && en[key] !== '', 'en ' + key);
  }
  assert.ok(zhTW['solo.squad.many'].includes('{n}') && en['solo.squad.many'].includes('{n}'));
});

test('the follow / hold strings exist in both languages (G74b)', async () => {
  const [{ zhTW }, { en }] = await Promise.all([
    import('../web/js/i18n/locales/zh-TW.js'), import('../web/js/i18n/locales/en.js'),
  ]);
  for (const key of ['controls.key.g', 'controls.squadOrder', 'squad.order.hold', 'squad.order.follow', 'solo.squad.key', 'prompt.reviveFirst']) {
    assert.ok(typeof zhTW[key] === 'string' && zhTW[key] !== '', 'zh-TW ' + key);
    assert.ok(typeof en[key] === 'string' && en[key] !== '', 'en ' + key);
  }
});
