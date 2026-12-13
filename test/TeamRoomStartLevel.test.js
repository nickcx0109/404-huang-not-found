import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomStartChoice } from '../web/js/ui/hud/logic/RoomStartChoice.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ReadyRoomScreen } from '../web/js/ui/hud/ReadyRoomScreen.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { RoomLevelNavigation } from '../web/js/play/RoomLevelNavigation.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  return { tag, hidden: false, disabled: false, children: [], attributes: {},
    classList: { add() {}, toggle() {} },
    appendChild(child) { this.children.push(child); return child; },
    setAttribute(key, value) { this.attributes[key] = value; }, remove() {},
  };
}
const lobby = { state: 'team-lobby', teamCode: 'AB2C', isHost: true, level: 'ch2', startLevel: 'ch2', roster: [] };

test('RoomStartChoice waits for the server and rejects invalid, duplicate and locked choices', () => {
  const choice = new RoomStartChoice();
  const asked = [];
  choice.handler = level => asked.push(level);
  choice.show(lobby);
  for (const level of ['ch1', 'ch2', 'nope']) choice.choose(level);
  assert.deepEqual(asked, ['ch1']);
  assert.equal(choice.value, 'ch2');
  choice.show({ ...lobby, isHost: false });
  choice.choose('ch3');
  assert.deepEqual(asked, ['ch1']);
  choice.show({ state: 'team-regroup', level: 'ch3_roof' });
  assert.equal(choice.value, 'ch3_roof', 'old servers fall back to current room level');
  assert.equal(choice.locked, true);
});

test('host selector offers all floors, requests a choice and shows the server acknowledgement', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  const asked = [];
  screen.onStartLevel(level => asked.push(level));
  screen.sync(lobby);
  assert.equal(screen.startLevel.select.disabled, false);
  assert.equal(screen.startLevel.select.value, 'ch2');
  assert.equal(screen.startLevel.options.size, 5);
  assert.match(screen.startLevel.options.get('ch3_roof').textContent, /屋頂 Boss/);
  assert.equal(screen.startLevel.hostNote.hidden, true);
  screen.startLevel.select.value = 'ch3_roof';
  screen.startLevel.select.onchange();
  assert.deepEqual(asked, ['ch3_roof']);
  assert.equal(screen.startLevel.select.value, 'ch2');
  screen.sync({ ...lobby, level: 'ch3_roof', startLevel: 'ch3_roof' });
  assert.equal(screen.startLevel.select.value, 'ch3_roof');
  screen.dispose();
  assert.equal(screen.startLevel.select.onchange, null);
});

test('guest and retry selectors show the chosen start read-only, in both languages', () => {
  const i18n = new I18n();
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { i18n });
  const asked = [];
  screen.onStartLevel(level => asked.push(level));
  screen.sync({ ...lobby, isHost: false });
  assert.equal(screen.startLevel.select.disabled, true);
  assert.equal(screen.startLevel.hostNote.hidden, false);
  assert.equal(screen.startLevel.hostNote.textContent, '由房主選擇。');
  screen.startLevel.select.value = 'ch1'; screen.startLevel.select.onchange();
  assert.deepEqual(asked, []);
  i18n.setLocale('en');
  assert.equal(screen.startLevel.text.textContent, 'Starting level');
  assert.match(screen.startLevel.options.get('ch3_roof').textContent, /Rooftop Boss/);
  assert.equal(screen.startLevel.hostNote.textContent, 'The host chooses.');
  screen.sync({ ...lobby, state: 'starting' });
  assert.equal(screen.startLevel.select.disabled, true);
  const retry = new ReadyRoomScreen({ createElement: fakeNode });
  retry.sync({ ...lobby, state: 'team-regroup' });
  assert.equal(retry.startLevel.select.disabled, true);
  assert.equal(retry.startLevel.select.value, 'ch2');
  assert.match(retry.summary.textContent, /選定的起始關卡/);
});

test('SnapshotStatus preserves the selected start separately from the current floor', () => {
  const view = new NetworkedSession({ you: 'p1', room: { level: 'ch3_roof', startLevel: 'ch2', players: [] } });
  const status = new SnapshotStatus({}, {}).read(view);
  assert.equal(status.level, 'ch3_roof');
  assert.equal(status.startLevel, 'ch2');
});

test('RoomLevelNavigation keeps lobby sockets and openings on the page, then loads the run scene', () => {
  for (const state of ['lobby', 'picking', 'watching']) {
    assert.equal(RoomLevelNavigation.required({ level: 'ch2', state, cutscene: 'chapter2' }, 'ch1'), false);
  }
  for (const state of ['playing', 'regroup']) {
    assert.equal(RoomLevelNavigation.required({ level: 'ch2', state }, 'ch1'), true);
    assert.equal(RoomLevelNavigation.required({ level: 'ch2', state }, 'ch2'), false);
  }
  assert.equal(RoomLevelNavigation.required(null, 'ch1'), false);
});
