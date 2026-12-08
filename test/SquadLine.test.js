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


test('the key hint names the G key only when AI teammates come along (G74b)', () => {
  const zh = new I18n();
  assert.equal(SquadLine.keyHint({ mates: [] }, zh), '');
  assert.equal(SquadLine.keyHint({}, zh), '');
  assert.equal(SquadLine.keyHint({ mates: [{}] }, zh), '／G AI 跟著我／守在這裡');
  assert.equal(SquadLine.keyHint({ mates: [{}] }, new I18n({ locale: 'en' })), '／G AI FOLLOW / HOLD');
  assert.equal(ContinueScreen.describe({ state: 'lobby', mates: [{}, {}] }, zh).hint, zh.t('continue.hint'), 'the continue screen\'s hint is not a key line');
});

import { SoloLobbyScreen } from '../web/js/ui/hud/SoloLobbyScreen.js';
import { LobbyScreen } from '../web/js/ui/hud/LobbyScreen.js';

test('the solo restart screen of a level with no chapter adds the squad line; LobbyScreen does not (G81)', () => {
  for (const i18n of [new I18n(), new I18n({ locale: 'en' })]) {
    const alone = { state: 'lobby', mates: [] };
    assert.deepEqual(SoloLobbyScreen.describe(alone, i18n), LobbyScreen.describe(alone, i18n), 'alone it is LobbyScreen word for word');
    const two = { state: 'lobby', mates: [{}, {}] };
    const words = SoloLobbyScreen.describe(two, i18n);
    assert.equal(words.summary, i18n.t('lobby.summary') + SquadLine.suffix(two, i18n));
    assert.equal(words.hint, i18n.t('lobby.hint') + SquadLine.keyHint(two, i18n));
    assert.equal(words.title, i18n.t('lobby.title'));
    assert.equal(LobbyScreen.describe(two, i18n).summary, i18n.t('lobby.summary'), 'the shared LobbyScreen is unchanged');
  }
  assert.equal(SoloLobbyScreen.describe({ state: 'playing', mates: [{}] }), null);
  assert.ok(new SoloLobbyScreen(fakeDoc()) instanceof LobbyScreen);
});

test('a single-player restart on a level with no chapter uses SoloLobbyScreen (G81)', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../web/js/play/installGameplay.js', import.meta.url), 'utf8');
  assert.match(source, /new SoloLobbyScreen\(doc/);
});

function fakeDoc() {
  const node = () => ({
    hidden: false, textContent: '', className: '', children: [], style: {}, classList: { add() {}, remove() {}, toggle() {} },
    appendChild(child) { this.children.push(child); return child; }, setAttribute() {}, remove() {}, focus() {},
  });
  return { createElement: node, addEventListener() {}, removeEventListener() {} };
}
