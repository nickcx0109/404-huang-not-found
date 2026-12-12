import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { PauseEntry, EventPauseEntry } from '../web/js/ui/hud/pause/PauseEntry.js';
import { RestartRunEntry } from '../web/js/ui/hud/pause/RestartRunEntry.js';
import { MainMenuEntry } from '../web/js/ui/hud/pause/MainMenuEntry.js';
import { LeaveTeamEntry } from '../web/js/ui/hud/pause/LeaveTeamEntry.js';
import { PauseMenu } from '../web/js/ui/hud/pause/PauseMenu.js';
import { LocalPauseMenu } from '../web/js/ui/hud/pause/LocalPauseMenu.js';
import { OnlinePauseMenu } from '../web/js/ui/hud/pause/OnlinePauseMenu.js';

test('PauseEntry is abstract; EventPauseEntry emits its event', () => {
  assert.throws(() => new PauseEntry('x', 'k'), TypeError);
  class Bare extends PauseEntry {}
  assert.throws(() => new Bare('x', 'k').activate(null), /activate/);
  const bus = new EventBus();
  const seen = [];
  bus.on('e', () => seen.push('e'));
  new EventPauseEntry('x', 'k', 'e').activate(bus);
  assert.deepEqual(seen, ['e']);
});

test('each entry has its id, label key and event', () => {
  const cases = [
    [new RestartRunEntry(), 'restart', 'pause.restart', EVENTS.PAUSE_RESTART_REQUESTED],
    [new MainMenuEntry(), 'main-menu', 'pause.mainMenu', EVENTS.PAUSE_MENU_REQUESTED],
    [new LeaveTeamEntry(), 'leave-team', 'pause.leaveTeam', EVENTS.MENU_REQUESTED],
  ];
  for (const [entry, id, labelKey, event] of cases) {
    assert.equal(entry.id, id);
    assert.equal(entry.labelKey, labelKey);
    const bus = new EventBus();
    const seen = [];
    for (const name of Object.values(EVENTS)) bus.on(name, () => seen.push(name));
    entry.activate(bus);
    assert.deepEqual(seen, [event]);
    assert.doesNotThrow(() => entry.activate(null));
  }
});

test('the menus offer their entries', () => {
  assert.deepEqual(new PauseMenu().entries(), []);
  assert.equal(new PauseMenu().noteKey, null);
  assert.deepEqual(new LocalPauseMenu().entries().map(e => e.id), ['restart', 'main-menu']);
  assert.equal(new LocalPauseMenu().noteKey, null);
  assert.deepEqual(new OnlinePauseMenu().entries().map(e => e.id), ['leave-team']);
  assert.equal(new OnlinePauseMenu().noteKey, 'pause.onlineNote');
});

test('words: a pause single player, a running menu online', () => {
  const i18n = new I18n();
  assert.deepEqual(new PauseMenu().describe(true, i18n), { title: '暫停', resume: '繼續遊戲' });
  assert.deepEqual(new OnlinePauseMenu().describe(true, i18n), { title: '選單（線上進行中）', resume: '回到遊戲' });
  assert.deepEqual(new OnlinePauseMenu().describe(false, i18n), { title: '遊戲開始', resume: '進入遊戲' });
  for (const entered of [true, false]) {
    assert.deepEqual(new LocalPauseMenu().describe(entered, i18n), new PauseMenu().describe(entered, i18n));
  }
  i18n.setLocale('en');
  assert.equal(new OnlinePauseMenu().describe(true, i18n).title, 'MENU (GAME STILL RUNNING)');
});

const status = (extra = {}) => ({ state: 'playing', down: false, pinned: false, mates: [{ down: false, pinned: false }], ...extra });

test('the entries are always enabled; single player cannot change its AI teammates while playing (G122)', () => {
  for (const entry of [new RestartRunEntry(), new MainMenuEntry(), new LeaveTeamEntry()]) {
    assert.equal(entry.enabled(status({ down: true, state: 'lobby' })), true, entry.id);
  }
  assert.ok(new LocalPauseMenu().entries().every(entry => !entry.id.startsWith('squad')));
  assert.equal(new LocalPauseMenu().noteFor(status({ down: true })), null);
  assert.equal(new OnlinePauseMenu().noteFor(status({ down: true })), 'pause.onlineNote');
});
