import test from 'node:test';
import assert from 'node:assert/strict';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

const PAUSE_KEYS = ['pause.restart', 'pause.mainMenu', 'pause.leaveTeam', 'pause.onlineTitle', 'pause.onlineResume', 'pause.onlineNote'];
const OTHER_KEYS = ['settings.controlsSheet',
  ...['wasd', 'arrows', 'mouse', 'shift', 'space', 'leftClick', 'rightClick', 'r', 'e', 'holdE', 'digits', 'wheel', 'throwCombo', 'f', 'esc'].map(k => `controls.key.${k}`),
  ...['move', 'look', 'sprint', 'jump', 'fire', 'secondary', 'reload', 'interact', 'holdInteract', 'slots', 'cycle', 'throw', 'flashlight', 'menu'].map(k => `controls.${k}`)];

test('every pause exit and key binding string exists in both locales', () => {
  for (const [name, dict] of [['zh-TW', zhTW], ['en', en]]) {
    for (const key of [...PAUSE_KEYS, ...OTHER_KEYS]) {
      assert.equal(typeof dict[key], 'string', `${name} lacks ${key}`);
      assert.notEqual(dict[key].trim(), '', `${name} has an empty ${key}`);
    }
  }
});

// pause.onlineNote is the one exception: it says the game does NOT pause, so it must name the word.
test('only pause.title talks about a pause; the new pause.* words never claim one', () => {
  for (const [name, dict] of [['zh-TW', zhTW], ['en', en]]) {
    for (const key of PAUSE_KEYS.filter(k => k !== 'pause.onlineNote')) {
      assert.ok(!dict[key].includes('暫停'), `${name} ${key} says 暫停`);
      assert.ok(!/paus/i.test(dict[key]), `${name} ${key} says pause`);
    }
  }
});

test('pause.onlineNote denies the pause instead of claiming one', () => {
  assert.match(zhTW['pause.onlineNote'], /不會暫停/);
  assert.match(en['pause.onlineNote'], /does not pause/);
});
