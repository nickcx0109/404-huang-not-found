import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { GameplayLifecycle, RunEntrance, RESULT_ROUTES } from '../web/js/game/GameplayLifecycle.js';
import { GameOverScreen } from '../web/js/ui/hud/GameOverScreen.js';
import { VictoryScreen } from '../web/js/ui/hud/VictoryScreen.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const node = {
    tag, hidden: false, textContent: '', type: '', className: '', children: [], attributes: {}, onclick: null, focused: 0,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(child) {
      child.parentElement?.children.splice(child.parentElement.children.indexOf(child), 1);
      node.children.push(child);
      child.parentElement = node;
      return child;
    },
    setAttribute(name, value) { node.attributes[name] = value; },
    remove() {},
    focus() { node.focused++; },
  };
  return node;
}

const fakeDoc = () => ({ createElement: fakeNode, addEventListener() {}, removeEventListener() {} });

test('the result screens offer 「重新開始」 (focused) and 「回到主畫面」, each its own request', () => {
  for (const [Screen, state] of [[GameOverScreen, 'game-over'], [VictoryScreen, 'victory']]) {
    const events = new EventBus();
    const heard = [];
    events.on(EVENTS.RESTART_REQUESTED, () => heard.push('restart'));
    events.on(EVENTS.MENU_REQUESTED, () => heard.push('menu'));
    const i18n = new I18n();
    const screen = new Screen(fakeDoc(), { i18n });
    screen.bind(events);
    screen.sync({ state: 'playing' });
    assert.equal(screen.el.hidden, true);
    screen.sync({ state, wave: 2, kills: 5 });
    assert.equal(screen.el.hidden, false);
    const actions = screen.panel.children.find(node => node.className === 'hud-result-actions');
    assert.deepEqual(actions.children, [screen.button, screen.menuButton], 'side by side, 重新開始 first');
    assert.equal(screen.button.textContent, '重新開始');
    assert.equal(screen.menuButton.textContent, '回到主畫面');
    assert.equal(screen.button.focused, 1, 'the focus starts on 重新開始');
    assert.equal(screen.hint.textContent, '↑↓ 選擇，Enter 確認');
    screen.button.onclick();
    screen.menuButton.onclick();
    assert.deepEqual(heard, ['restart', 'menu']);
    i18n.setLocale('en');
    assert.equal(screen.button.textContent, 'RESTART', 'both buttons follow the language');
    assert.equal(screen.menuButton.textContent, 'MAIN MENU');
    screen.dispose();
    assert.equal(screen.menuButton.onclick, null);
  }
  const english = GameOverScreen.describe({ state: 'game-over', wave: 1, kills: 0 }, new I18n({ locale: 'en' }));
  assert.equal(english.action, 'RESTART');
  assert.equal(english.menu, 'MAIN MENU');
});

test('GameplayLifecycle enters the next run by the request: first, retry or menu', () => {
  assert.equal(RESULT_ROUTES.get(EVENTS.RESTART_REQUESTED), RunEntrance.RETRY);
  assert.equal(RESULT_ROUTES.get(EVENTS.MENU_REQUESTED), RunEntrance.MENU);
  const events = new EventBus();
  const entrances = [];
  let over = false;
  const lifecycle = new GameplayLifecycle(events, entrance => {
    entrances.push(entrance);
    over = false;
    return { session: { get canRestart() { return over; } }, dispose() {} };
  });
  assert.deepEqual(entrances, ['first']);
  events.emit(EVENTS.RESTART_REQUESTED);
  events.emit(EVENTS.MENU_REQUESTED);
  assert.deepEqual(entrances, ['first'], 'a run that is still going is not thrown away');
  over = true;
  events.emit(EVENTS.RESTART_REQUESTED);
  assert.deepEqual(entrances, ['first', 'retry']);
  events.emit(EVENTS.RESTART_REQUESTED);
  assert.deepEqual(entrances, ['first', 'retry'], 'the fresh run is not over');
  over = true;
  events.emit(EVENTS.MENU_REQUESTED);
  assert.deepEqual(entrances, ['first', 'retry', 'menu']);
  lifecycle.restart();
  assert.equal(entrances.at(-1), 'menu', 'a forced restart (debug) goes behind the menu, as before');
  lifecycle.dispose();
  over = true;
  events.emit(EVENTS.MENU_REQUESTED);
  assert.equal(entrances.length, 4);
  assert.equal([...events._listeners.values()].reduce((total, set) => total + set.size, 0), 0);
});
