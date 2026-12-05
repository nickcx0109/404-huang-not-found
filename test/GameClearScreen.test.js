import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ResultScreen } from '../web/js/ui/hud/ResultScreen.js';
import { VictoryScreen } from '../web/js/ui/hud/VictoryScreen.js';
import { GameClearScreen } from '../web/js/ui/hud/GameClearScreen.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const node = {
    tag, hidden: false, textContent: '', type: '', className: '', children: [], attributes: {}, onclick: null,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(child) {
      child.parentElement?.children.splice(child.parentElement.children.indexOf(child), 1);
      node.children.push(child);
      child.parentElement = node;
      return child;
    },
    insertBefore(child, before) {
      child.parentElement?.children.splice(child.parentElement.children.indexOf(child), 1);
      node.children.splice(node.children.indexOf(before), 0, child);
      child.parentElement = node;
      return child;
    },
    setAttribute(name, value) { node.attributes[name] = value; },
    remove() {},
    focus() {},
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode, addEventListener() {}, removeEventListener() {} });

const won = Object.freeze({ state: 'victory', wave: 0, kills: 42, finale: false });
const cleared = Object.freeze({ ...won, finale: true });

test('the victory that finishes the story is 全破, never the ordinary victory, and the other way round', () => {
  const zh = new I18n();
  assert.equal(VictoryScreen.describe(cleared, zh), null);
  assert.equal(GameClearScreen.describe(won, zh), null);
  assert.equal(VictoryScreen.describe(won, zh).title, '勝利');
  assert.equal(VictoryScreen.describe({ state: 'victory', wave: 2, kills: 1 }, zh).title, '勝利', 'a status without finale');
  const clear = GameClearScreen.describe(cleared, zh);
  assert.deepEqual(Object.keys(clear).sort(), ['action', 'hint', 'menu', 'story', 'summary', 'title']);
  assert.deepEqual(clear, {
    title: '全破', story: '老黃得救了，四人搭上火箭前往火星。', summary: '擊殺 42',
    hint: '↑↓ 選擇，Enter 確認', action: '重新開始', menu: '回到主畫面',
  });
  for (const state of ['lobby', 'playing', 'game-over']) {
    assert.equal(GameClearScreen.describe({ ...cleared, state }, zh), null, 'only a victory: ' + state);
  }
});

test('the game-clear text follows the language and leaves the wave out', () => {
  const en = new I18n({ locale: 'en' });
  const clear = GameClearScreen.describe(cleared, en);
  assert.equal(clear.title, 'GAME CLEARED');
  assert.equal(clear.summary, 'KILLS  42');
  assert.equal(clear.action, 'RESTART');
  assert.doesNotMatch(clear.summary, /WAVE/);
  assert.match(ResultScreen.format(won, en), /WAVE/, 'the other result screens keep their wave');
});

test('GameClearScreen is a result screen: shows the story under the title, both buttons work, language switches', () => {
  const events = new EventBus();
  const heard = [];
  events.on(EVENTS.RESTART_REQUESTED, () => heard.push('restart'));
  events.on(EVENTS.MENU_REQUESTED, () => heard.push('menu'));
  const i18n = new I18n();
  const screen = new GameClearScreen(fakeDoc(), { i18n });
  assert.ok(screen instanceof ResultScreen);
  assert.match(screen.el.className, /hud-game-clear-screen/);
  screen.bind(events);
  screen.sync(won);
  assert.equal(screen.el.hidden, true, 'an ordinary victory is not the game cleared');
  screen.sync(cleared);
  assert.equal(screen.el.hidden, false);
  assert.equal(screen.title.textContent, '全破');
  assert.equal(screen.story.textContent, '老黃得救了，四人搭上火箭前往火星。');
  assert.equal(screen.summary.textContent, '擊殺 42');
  const order = screen.panel.children;
  assert.ok(order.indexOf(screen.title) < order.indexOf(screen.story) && order.indexOf(screen.story) < order.indexOf(screen.summary));
  screen.button.onclick();
  screen.menuButton.onclick();
  assert.deepEqual(heard, ['restart', 'menu']);
  i18n.setLocale('en');
  assert.equal(screen.title.textContent, 'GAME CLEARED');
  assert.equal(screen.story.textContent, 'Lao Huang is saved. The four of them board the rocket for Mars.');
  assert.equal(screen.menuButton.textContent, 'MAIN MENU');
  screen.dispose();
});
