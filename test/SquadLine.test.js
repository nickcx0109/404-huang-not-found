import test from 'node:test';
import assert from 'node:assert/strict';
import { SquadLine } from '../web/js/ui/hud/logic/SquadLine.js';
import { ContinueScreen } from '../web/js/ui/hud/ContinueScreen.js';
import { I18n } from '../web/js/i18n/I18n.js';

test('the squad line is empty with no AI and counts the mates otherwise (G74)', () => {
  const zh = new I18n();
  const en = new I18n({ locale: 'en' });
  assert.equal(SquadLine.suffix({ mates: [] }, zh), '');
  assert.equal(SquadLine.suffix({}, zh), '', 'a status without mates adds nothing');
  assert.equal(SquadLine.suffix({ mates: [{}] }, zh), '　·　帶 1 位 AI 隊友');
  assert.equal(SquadLine.suffix({ mates: [{}, {}] }, zh), '　·　帶 2 位 AI 隊友');
  assert.equal(SquadLine.suffix({ mates: [{}] }, en), '　·　With 1 AI teammate');
  assert.equal(SquadLine.suffix({ mates: [{}, {}] }, en), '　·　With 2 AI teammates');
  assert.equal(SquadLine.count({ mates: [{}, {}] }), 2);
});

test('ContinueScreen\'s summary gets the squad line, and none for a lone player', () => {
  const i18n = new I18n();
  const alone = ContinueScreen.describe({ state: 'lobby', goal: 'lobby.summary', mates: [] }, i18n);
  assert.equal(alone.summary, i18n.t('lobby.summary'));
  const two = ContinueScreen.describe({ state: 'lobby', goal: 'lobby.summary', mates: [{}, {}] }, i18n);
  assert.equal(two.summary, i18n.t('lobby.summary') + '　·　帶 2 位 AI 隊友');
});

import { ChapterStartScreen } from '../web/js/ui/hud/ChapterStartScreen.js';
import { ChapterCatalog } from '../web/js/level/ChapterCatalog.js';

test('the start screen\'s key hint names the G key only when AI teammates come along (G74b)', () => {
  const zh = new I18n();
  assert.equal(SquadLine.keyHint({ mates: [] }, zh), '');
  assert.equal(SquadLine.keyHint({}, zh), '');
  assert.equal(SquadLine.keyHint({ mates: [{}] }, zh), '／G AI 跟著我／守在這裡');
  assert.equal(SquadLine.keyHint({ mates: [{}] }, new I18n({ locale: 'en' })), '／G AI FOLLOW / HOLD');
  const chapter = ChapterCatalog.standard().byId('ch1');
  const alone = ChapterStartScreen.describeChapter({ state: 'lobby', mates: [] }, chapter, zh).hint;
  assert.equal(alone, zh.t('lobby.hint'), 'alone the hint is as before');
  assert.equal(ChapterStartScreen.describeChapter({ state: 'lobby', mates: [{}, {}] }, chapter, zh).hint, alone + '／G AI 跟著我／守在這裡');
  assert.equal(ContinueScreen.describe({ state: 'lobby', mates: [{}, {}] }, zh).hint, zh.t('continue.hint'), 'the continue screen\'s hint is not a key line');
});
