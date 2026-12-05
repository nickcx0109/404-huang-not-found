import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineLobbyScreen } from '../web/js/ui/hud/OnlineLobbyScreen.js';
import { PlayerName } from '../web/js/net/PlayerName.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ReadyRoomScreen } from '../web/js/ui/hud/ReadyRoomScreen.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null, style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() {},
    select() {},
  };
  return node;
}

function lobby(options = {}) {
  const i18n = new I18n();
  const screen = new OnlineLobbyScreen({ createElement: fakeNode }, { names: new PlayerName(null), i18n, ...options });
  const calls = [];
  screen.onTeam({ create: (...args) => calls.push(args), join: () => {} });
  return { screen, calls, i18n };
}

test('the lobby offers three chapters, the page\'s one is pressed, and create sends the chosen level', () => {
  const { screen, calls } = lobby({ level: 'ch1' });
  assert.equal(screen.picker.buttons.size, 3);
  assert.equal(screen.picker.buttons.get('ch1').attributes['aria-pressed'], 'true');
  assert.equal(screen.picker.buttons.get('ch3').attributes['aria-pressed'], 'false');
  screen.picker.buttons.get('ch3').onclick();
  assert.equal(screen.picker.buttons.get('ch3').attributes['aria-pressed'], 'true');
  assert.equal(screen.picker.buttons.get('ch1').attributes['aria-pressed'], 'false');
  screen.createButton.onclick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], undefined);
  assert.equal(calls[0][2], 'ch3');
});

test('a busy lobby disables the chapter buttons', () => {
  const { screen } = lobby({ level: 'ch1' });
  screen.setStatus('...', { busy: true });
  assert.ok([...screen.picker.buttons.values()].every(button => button.disabled));
  screen.setStatus('', { busy: false });
  assert.ok([...screen.picker.buttons.values()].every(button => !button.disabled));
});

test('chapter buttons are written in the current language', () => {
  const { screen, i18n } = lobby({ level: 'ch1' });
  assert.equal(screen.picker.buttons.get('ch3').textContent, '第 3 章　總部救人');
  i18n.setLocale('en');
  assert.equal(screen.picker.buttons.get('ch3').textContent, 'CHAPTER 3 · Rescue at Headquarters');
});

test('a lobby without a page level presses nothing and creates with a null level', () => {
  const { screen, calls } = lobby();
  assert.ok([...screen.picker.buttons.values()].every(button => button.attributes['aria-pressed'] === 'false'));
  screen.createButton.onclick();
  assert.equal(calls[0][2], null);
});

function roomStatus(room) {
  const view = new NetworkedSession({ you: 'p1', room: { t: 'room', code: 'AB2C', you: 'p1', host: 'p1', level: 'ch2', state: 'lobby',
    players: [{ id: 'p1', name: 'Ann' }], ...room } });
  return new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
}

test('the status carries the room level', () => {
  assert.equal(roomStatus({}).level, 'ch2');
  assert.equal(roomStatus({ level: undefined }).level, null);
});

test('the team room names the room\'s chapter, also for a later level of it, and hides the line for other levels', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  screen.sync(roomStatus({}));
  assert.equal(screen.chapterLine.textContent, '章節：第 2 章\u3000堅守陣地');
  assert.equal(screen.chapterLine.hidden, false);
  screen.sync(roomStatus({ level: 'ch3_roof' }));
  assert.equal(screen.chapterLine.textContent, '章節：第 3 章\u3000總部救人');
  screen.sync(roomStatus({ level: 'test' }));
  assert.equal(screen.chapterLine.hidden, true);
});

test('the ready room inherits the chapter line', () => {
  const screen = new ReadyRoomScreen({ createElement: fakeNode });
  screen.sync(roomStatus({ state: 'regroup', players: [{ id: 'p1', name: 'Ann', hero: 'A' }] }));
  assert.equal(screen.chapterLine.textContent, '章節：第 2 章\u3000堅守陣地');
  assert.equal(screen.chapterLine.hidden, false);
});
