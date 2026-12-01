import test from 'node:test';
import assert from 'node:assert/strict';
import { PickupMirror } from '../web/js/net/PickupMirror.js';
import { createWeaponCatalog } from '../web/js/game/createSession.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ConnectionScreen } from '../web/js/ui/hud/ConnectionScreen.js';
import { LobbyScreen } from '../web/js/ui/hud/LobbyScreen.js';
import { OnlineLobbyScreen } from '../web/js/ui/hud/OnlineLobbyScreen.js';
import { PlayerName } from '../web/js/net/PlayerName.js';
import { teamErrorText } from '../web/js/net/teamErrors.js';
import { I18n } from '../web/js/i18n/I18n.js';

test('PickupMirror places the level\'s weapon spots and fills them only from snapshots', () => {
  const catalog = createWeaponCatalog();
  const level = { markers: [
    { id: 'w1', type: 'weapon', x: 1, z: 2 },
    { id: 'h1', type: 'healing', x: 3, z: 4 },
    { id: 'exit', type: 'exit', x: 0, z: 0 },
  ] };
  const mirror = PickupMirror.fromLevel(level, catalog);
  assert.deepEqual(mirror.pickups.map(pickup => pickup.id), ['w1', 'h1']);
  assert.ok(mirror.pickups.every(pickup => pickup.empty && pickup.weapon === null), 'nothing lies there before the server says so');
  assert.deepEqual(mirror.apply([{ id: 'w1', item: 'rifle' }, { id: 'h1', item: 'bandage' }, { id: 'zz', item: 'rifle' }]), ['w1', 'h1']);
  assert.equal(mirror.pickups[0].weapon.id, 'rifle');
  assert.ok(catalog.entry(mirror.pickups[0].weapon.id).look, 'WeaponPickupViews can size it');
  assert.deepEqual(mirror.apply([{ id: 'w1', item: 'rifle' }]), [], 'unchanged spots are not refreshed');
  assert.deepEqual(mirror.apply([{ id: 'w1', item: null }, { id: 'h1', item: 'no-such-item' }]), ['w1', 'h1']);
  assert.equal(mirror.pickups[0].empty, true);
  assert.deepEqual(mirror.apply(undefined), []);
});

const room = { t: 'room', code: 'AB2C', you: 'p2', level: 'ch2', state: 'lobby',
  players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] };

function status(view) {
  return new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
}

test('the team room shows the code and roster until the server game runs', () => {
  const view = new NetworkedSession({ you: 'p2', room });
  let read = status(view);
  assert.equal(read.teamCode, 'AB2C');
  assert.deepEqual(read.roster, [{ id: 'p1', name: 'Ann', you: false, host: false, hero: null }, { id: 'p2', name: 'Bo', you: true, host: false, hero: null }]);
  assert.equal(LobbyScreen.describe(read), null, 'the single-player start screen stays hidden online');
  assert.equal(TeamRoomScreen.describe(read).title, 'AB2C');
  assert.equal(TeamRoomScreen.describe(read).action, '開始遊戲');
  view.starting = true;
  assert.equal(TeamRoomScreen.describe(status(view)).action, '開始中…');
  view.applySnapshot({ t: 'snapshot', tick: 1, time: 10, ack: -1, state: 'playing', wave: 1, kills: 0, players: [], enemies: [] });
  assert.equal(TeamRoomScreen.describe(status(view)), null);
  assert.equal(ConnectionScreen.describe(status(view)), null);
  view.connection = 'reconnecting';
  assert.equal(ConnectionScreen.describe(status(view)).title, '連線中斷');
  view.connection = 'lost';
  view.notice = 'started';
  read = status(view);
  assert.equal(read.notice, 'started');
  assert.match(ConnectionScreen.describe(read).summary, /已經開始/);
});

test('only the host sees the start button; the others read 等房主開始', () => {
  const hosted = { ...room, host: 'p1' };
  const guestView = new NetworkedSession({ you: 'p2', room: hosted });
  const hostView = new NetworkedSession({ you: 'p1', room: { ...hosted, you: 'p1' } });
  assert.equal(guestView.host, 'p1');
  assert.deepEqual([hostView.isHost, guestView.isHost], [true, false]);
  assert.equal(new NetworkedSession({ you: 'p2', room }).isHost, true, 'a server that names no host lets anyone start');

  const guest = status(guestView);
  assert.equal(guest.isHost, false);
  assert.deepEqual(guest.roster.map(player => player.host), [true, false]);
  assert.equal(TeamRoomScreen.label(guest.roster[0]), 'Ann（房主）');
  assert.equal(TeamRoomScreen.label(guest.roster[1]), 'Bo（你）');
  assert.match(TeamRoomScreen.describe(guest).hint, /等房主開始/);
  assert.equal(TeamRoomScreen.describe(guest).host, false);
  const host = status(hostView);
  assert.equal(host.isHost, true);
  assert.doesNotMatch(TeamRoomScreen.describe(host).hint, /等房主/);

  const screen = new TeamRoomScreen({ createElement: fakeNode });
  screen.sync(guest);
  assert.equal(screen.el.hidden, false);
  assert.equal(screen.button.hidden, true, 'no start button for a guest');
  assert.equal(screen.hint.textContent, TeamRoomScreen.describe(guest).hint);
  assert.equal(screen.hint.classList.contains('is-waiting'), true, 'a guest can only wait');
  assert.equal(screen.roster.children.length, 3, 'three seats, taken or not');
  assert.deepEqual(screen.seats.map(seat => seat.name.textContent), ['Ann', 'Bo', '等待加入…']);
  assert.deepEqual(screen.seats.map(seat => seat.host.textContent), ['房主', '', '']);
  assert.deepEqual(screen.seats.map(seat => seat.you.hidden), [true, false, true]);
  assert.equal(screen.seats[0].el.attributes['aria-label'], 'Ann（房主）');
  assert.equal(screen.seats[2].el.classList.contains('is-empty'), true);
  screen.sync(host);
  assert.equal(screen.button.hidden, false);
  assert.equal(screen.hint.classList.contains('is-waiting'), false, 'the host decides when to start');

  // The host leaves: the server names p2, who now gets the button.
  guestView.applyRoom({ ...hosted, host: 'p2', players: [{ id: 'p2', name: 'Bo' }] });
  screen.sync(status(guestView));
  assert.equal(screen.button.hidden, false);
  assert.equal(screen.seats[0].el.attributes['aria-label'], 'Bo（房主）（你）');
  assert.deepEqual(screen.seats.map(seat => seat.el.classList.contains('is-empty')), [false, true, true]);
});

test('the copy button copies the team code, or selects it and names the keys when the clipboard is refused', async () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  assert.equal(await screen.copy(), false, 'no code yet: nothing to copy');
  screen.sync(status(new NetworkedSession({ you: 'p2', room })));
  assert.equal(screen.codeLabel.textContent, '隊伍編號');
  assert.equal(screen.title.textContent, 'AB2C');

  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const written = [];
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true,
      value: { platform: 'Win32', clipboard: { writeText: async text => { written.push(text); } } } });
    assert.equal(await screen.copy(), true);
    assert.deepEqual(written, ['AB2C']);
    assert.equal(screen.copyButton.textContent, '已複製');

    Object.defineProperty(globalThis, 'navigator', { configurable: true,
      value: { platform: 'Win32', clipboard: { writeText: async () => { throw new Error('refused'); } } } });
    assert.equal(await screen.copy(), false);
    assert.equal(screen.copyButton.textContent, '按 Ctrl+C 複製', 'the code stays on screen to copy by hand');
  } finally {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
    else delete globalThis.navigator;
  }
  assert.equal(TeamRoomScreen.copyKeys('MacIntel'), '\u2318C');
  assert.equal(TeamRoomScreen.copyKeys('Linux x86_64'), 'Ctrl+C');
});

test('not-host has its own text', () => {
  assert.match(teamErrorText('not-host'), /房主/);
});

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() {},
  };
  return node;
}

test('OnlineLobbyScreen remembers the name, cleans the code and keeps typing away from the game', () => {
  const store = new Map([['net:player-name', 'Nick']]);
  const names = new PlayerName({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const i18n = new I18n();
  const screen = new OnlineLobbyScreen({ createElement: fakeNode }, { names, i18n });
  assert.equal(screen.nameInput.value, 'Nick');
  const calls = [];
  screen.onTeam({ create: name => calls.push(['create', name]), join: (name, code) => calls.push(['join', name, code]) });
  screen.nameInput.value = ' Amy ';
  screen.createButton.onclick();
  assert.deepEqual(calls.pop(), ['create', 'Amy']);
  assert.equal(store.get('net:player-name'), 'Amy');
  screen.codeInput.value = 'ab2';
  screen.joinButton.onclick();
  assert.equal(calls.length, 0, 'a short code is not sent');
  assert.equal(screen.status.classList.contains('is-error'), true);
  assert.match(screen.status.textContent, /隊伍編號/);
  i18n.setLocale('en');
  assert.equal(screen.status.textContent, 'Team code must be 4 alphanumeric characters.');
  screen.codeInput.value = 'ab-2c';
  screen.codeInput.dispatch('input');
  assert.equal(screen.codeInput.value, 'AB2C');
  screen.codeInput.dispatch('keydown', { key: 'Enter', stopPropagation() {} });
  assert.deepEqual(calls.pop(), ['join', 'Amy', 'AB2C']);
  let stopped = false;
  screen.nameInput.dispatch('keydown', { key: 'w', stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true, 'W in the name field does not walk');
  screen.setStatus('建立隊伍中…', { busy: true });
  assert.equal(screen.createButton.disabled, true);
  assert.equal(screen.joinButton.disabled, true);
  assert.equal(screen.status.classList.contains('is-busy'), true, 'the status lamp beats while the server is asked');
  screen.setStatus('', {});
  assert.equal(screen.status.classList.contains('is-busy'), false);
});

test('an invite link fills in the team code and says what is left to do', () => {
  const i18n = new I18n();
  const screen = new OnlineLobbyScreen({ createElement: fakeNode }, { names: new PlayerName(null), i18n });
  assert.equal(screen.prefill('ab2c'), true);
  assert.equal(screen.codeInput.value, 'AB2C');
  assert.match(screen.status.textContent, /AB2C.*加入隊伍/);
  assert.equal(screen.status.classList.contains('is-error'), false);
  i18n.setLocale('en');
  assert.match(screen.status.textContent, /AB2C.*Join Team/);
  assert.equal(screen.prefill('nope!'), false, 'a broken code is not put in the field');
  assert.equal(screen.codeInput.value, 'AB2C');
});

test('OnlineLobbyScreen says who you are in the room and what each way in does, in both languages', () => {
  const names = new PlayerName(null);
  const i18n = new I18n();
  const screen = new OnlineLobbyScreen({ createElement: fakeNode }, { names, i18n });
  assert.equal(screen.nameLabel.textContent, '你的名字');
  assert.equal(screen.nameInput.placeholder, 'PLAYER', 'the empty field shows the name you get without typing');
  assert.match(screen.nameNote.textContent, /PLAYER/);
  assert.equal(screen.createChoice.title.textContent, '我要開隊');
  assert.equal(screen.joinChoice.title.textContent, '我有編號');
  assert.equal(screen.joinButton.textContent, '加入隊伍');
  i18n.setLocale('en');
  assert.equal(screen.nameLabel.textContent, 'Your name');
  assert.equal(screen.createChoice.title.textContent, 'Start a team');
  assert.match(screen.joinChoice.note.textContent, /4-character code/);
  assert.equal(screen.or.textContent, 'or');
  assert.equal(screen.joinButton.textContent, 'Join Team');
});
