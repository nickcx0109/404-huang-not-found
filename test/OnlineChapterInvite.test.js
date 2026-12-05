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

function fakeWriter(result) {
  const written = [];
  return { written, write: async text => { written.push(text); return result; } };
}

const PAGE = 'http://localhost:8787/web/index.html?level=ch2&play=1';
const LINK = 'http://localhost:8787/web/index.html?play=1&level=ch2&join=AB2C';

test('the invite button builds the link, shows for a team in the lobby and copies it', async () => {
  const writer = fakeWriter('copied');
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { invite: { href: () => PAGE, writer } });
  screen.sync(roomStatus({}));
  assert.equal(screen.invite.button.hidden, false);
  assert.equal(screen.invite.link, LINK);
  assert.equal(screen.invite.button.textContent, '複製邀請連結');
  assert.equal(await screen.invite.copy(), 'copied');
  assert.equal(screen.invite.button.textContent, '已複製邀請連結');
  assert.deepEqual(writer.written, [LINK]);
  assert.equal(screen.invite.field.hidden, true);
});

test('when nothing could be copied the link is shown in a selected field and the keys are named', async () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { invite: { href: () => PAGE, writer: fakeWriter('failed'), keys: () => 'Ctrl+C' } });
  let selected = false;
  screen.invite.field.select = () => { selected = true; };
  screen.sync(roomStatus({}));
  assert.equal(await screen.invite.copy(), 'failed');
  assert.equal(screen.invite.button.textContent, '按 Ctrl+C 複製連結');
  assert.equal(screen.invite.field.hidden, false);
  assert.equal(screen.invite.field.value, LINK);
  assert.equal(selected, true);
});

test('the invite text follows the language and resets when the link changes', async () => {
  const i18n = new I18n();
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { i18n, invite: { href: () => PAGE, writer: fakeWriter('copied') } });
  screen.sync(roomStatus({}));
  await screen.invite.copy();
  i18n.setLocale('en');
  assert.equal(screen.invite.button.textContent, 'Invite Link Copied');
  screen.sync(roomStatus({ code: 'ZZ9Z' }));
  assert.equal(screen.invite.button.textContent, 'Copy Invite Link');
});

test('without a page URL the invite button stays hidden and copy writes nothing', async () => {
  const writer = fakeWriter('copied');
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { invite: { href: () => null, writer } });
  screen.sync(roomStatus({}));
  assert.equal(screen.invite.button.hidden, true);
  assert.equal(await screen.invite.copy(), 'failed');
  assert.deepEqual(writer.written, []);
});

test('only a room that still takes members shows the invite button', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { invite: { href: () => PAGE, writer: fakeWriter('copied') } });
  screen.sync(roomStatus({}));
  assert.equal(screen.invite.button.hidden, false);
  screen.sync(roomStatus({ state: 'playing' }));
  assert.equal(screen.invite.button.hidden, true, 'starting');
  const ready = new ReadyRoomScreen({ createElement: fakeNode });
  ready.sync(roomStatus({ state: 'regroup', players: [{ id: 'p1', name: 'Ann', hero: 'A' }] }));
  assert.equal(ready.invite.button.hidden, true);
});
