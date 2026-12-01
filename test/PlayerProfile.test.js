import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerProfile, PROFILE_KEY } from '../web/js/core/PlayerProfile.js';
import { MenuRouter } from '../web/js/ui/hud/logic/MenuRouter.js';
import { MenuHud } from '../web/js/ui/hud/MenuHud.js';
import { ProfileScreen } from '../web/js/ui/hud/ProfileScreen.js';
import { OnlineLobbyScreen } from '../web/js/ui/hud/OnlineLobbyScreen.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { NetClient } from '../web/js/net/NetClient.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { Settings } from '../web/js/core/Settings.js';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { FakeTime, socketFactory } from './helpers/netFakes.js';

function memoryStorage(initial = []) {
  const map = new Map(initial);
  return {
    map,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

function fakeDoc() {
  const docListeners = {};
  function createElement(tag) {
    const listeners = {};
    const classes = new Set();
    const node = {
      tag,
      type: '',
      className: '',
      hidden: false,
      disabled: false,
      textContent: '',
      value: '',
      placeholder: '',
      maxLength: 0,
      spellcheck: true,
      children: [],
      attributes: {},
      onclick: null,
      classList: {
        add: (...names) => names.forEach(n => classes.add(n)),
        remove: (...names) => names.forEach(n => classes.delete(n)),
        contains: name => classes.has(name),
        toggle: (name, force) => {
          if (force ?? !classes.has(name)) classes.add(name);
          else classes.delete(name);
        },
      },
      appendChild(child) { node.children.push(child); return child; },
      insertBefore(child) { node.children.push(child); return child; },
      setAttribute(name, value) { node.attributes[name] = value; },
      getAttribute(name) { return node.attributes[name]; },
      addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
      removeEventListener(type, listener) {
        if (!listeners[type]) return;
        listeners[type] = listeners[type].filter(fn => fn !== listener);
      },
      dispatch(type, event = {}) {
        const evt = { preventDefault() {}, stopPropagation() {}, ...event };
        for (const listener of listeners[type] ?? []) listener(evt);
      },
      querySelectorAll() { return []; },
      remove() {},
      focus() {},
    };
    return node;
  }
  return {
    activeElement: null,
    createElement,
    addEventListener(type, listener) { (docListeners[type] ??= []).push(listener); },
    removeEventListener(type, listener) {
      if (!docListeners[type]) return;
      docListeners[type] = docListeners[type].filter(fn => fn !== listener);
    },
    dispatch(type, event = {}) {
      const evt = { preventDefault() {}, stopPropagation() {}, ...event };
      for (const listener of docListeners[type] ?? []) listener(evt);
    },
  };
}

test('PlayerProfile generates a persistent 4-digit tag and normalizes names', () => {
  const storage = memoryStorage();
  const profile = new PlayerProfile(storage, { random: () => 0.1234 });
  assert.equal(profile.hasName, false);
  assert.equal(profile.name, '');
  assert.equal(profile.tag, '1234');
  assert.equal(profile.displayId, '');
  assert.equal(profile.format(), 'PLAYER#1234');

  // Blank input is rejected without overwriting state.
  assert.equal(profile.setName('   '), false);
  assert.equal(profile.hasName, false);

  const changes = [];
  profile.onChange(detail => changes.push(detail));
  assert.equal(profile.setName('  Nick  '), true);
  assert.equal(profile.hasName, true);
  assert.equal(profile.name, 'Nick');
  assert.equal(profile.displayId, 'Nick#1234');
  assert.equal(storage.getItem('net:player-name'), 'Nick');
  assert.deepEqual(changes, [{ name: 'Nick', tag: '1234', displayId: 'Nick#1234' }]);

  // Reloading keeps both name and 4-digit tag even with a different RNG.
  const reloaded = new PlayerProfile(storage, { random: () => 0.9999 });
  assert.equal(reloaded.hasName, true);
  assert.equal(reloaded.name, 'Nick');
  assert.equal(reloaded.tag, '1234');
  assert.equal(reloaded.displayId, 'Nick#1234');

  // Long names are truncated to 24 chars via PlayerName.normalize.
  assert.equal(reloaded.setName('A'.repeat(30)), true);
  assert.equal(reloaded.name.length, 24);
  assert.equal(reloaded.displayId, 'A'.repeat(24) + '#1234');
});

test('PlayerProfile migrates legacy net:player-name visitors and survives blocked or garbled storage', () => {
  const legacyStorage = memoryStorage([['net:player-name', 'OldTimer']]);
  const migrated = new PlayerProfile(legacyStorage, { random: () => 0.042 });
  assert.equal(migrated.hasName, true);
  assert.equal(migrated.name, 'OldTimer');
  assert.equal(migrated.tag, '0420');
  assert.equal(migrated.displayId, 'OldTimer#0420');

  const reloaded = new PlayerProfile(legacyStorage, { random: () => 0.8888 });
  assert.equal(reloaded.name, 'OldTimer');
  assert.equal(reloaded.tag, '0420');

  const broken = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  const guarded = new PlayerProfile(broken, { random: () => 0.5678 });
  assert.equal(guarded.hasName, false);
  assert.equal(guarded.tag, '5678');
  assert.equal(guarded.setName('Ghost'), true);
  assert.equal(guarded.displayId, 'Ghost#5678');
  assert.deepEqual(guarded.resolve('   '), { name: 'Ghost', tag: '5678', displayId: 'Ghost#5678' });

  const garbled = memoryStorage([[PROFILE_KEY, '{bad-json']]);
  const recovered = new PlayerProfile(garbled, { random: () => 0.0007 });
  assert.equal(recovered.hasName, false);
  assert.equal(recovered.tag, '0007');
});

test('MenuRouter.replace switches screens without pushing onto the back stack', () => {
  const router = new MenuRouter();
  const calls = [];
  for (const id of ['profile', 'main', 'settings']) {
    router.register(id, { enter: () => calls.push('+' + id), exit: () => calls.push('-' + id) });
  }
  router.go('profile');
  assert.equal(router.replace('main'), true);
  assert.equal(router.current, 'main');
  assert.equal(router.back(), false);
  assert.deepEqual(calls, ['+profile', '-profile', '+main']);
});

test('ProfileScreen and MenuHud gate first-time visitors, reject blank names, and support bilingual text', () => {
  const doc = fakeDoc();
  const storage = memoryStorage();
  const profile = new PlayerProfile(storage, { random: () => 0.4321 });
  const i18n = new I18n({ locale: 'zh-TW' });
  const menu = new MenuHud(doc, null, { i18n, profile, settings: new Settings() });

  // First visit starts on profile screen; Escape does not leave it.
  menu.el.hidden = false;
  assert.equal(menu.back(), false);

  let completed = 0;
  const screen = new ProfileScreen(doc, profile, () => { completed++; }, { i18n });
  screen.enter();
  assert.equal(screen.blocksBack, true);
  assert.match(screen.previewEl.textContent, /----#4321/);

  // Submitting blank shows error and blocks completion.
  screen.nameInput.value = '   ';
  assert.equal(screen.confirm(), false);
  assert.equal(completed, 0);
  assert.equal(screen.errorEl.textContent, '請輸入有效的名字。');

  // Switching language updates all ProfileScreen copy including error.
  i18n.setLocale('en');
  assert.equal(screen.titleEl.textContent, 'PLAYER PROFILE');
  assert.equal(screen.errorEl.textContent, 'Please enter a valid name.');

  // Valid name succeeds and updates preview.
  screen.nameInput.value = 'Nick';
  screen.nameInput.dispatch('input');
  assert.equal(screen.errorEl.textContent, '');
  assert.match(screen.previewEl.textContent, /Nick#4321/);
  assert.equal(screen.confirm(), true);
  assert.equal(completed, 1);
  assert.equal(profile.displayId, 'Nick#4321');
  assert.equal(screen.blocksBack, false);

  // Returning visitor opens directly on main menu, not profile.
  const returningMenu = new MenuHud(doc, null, { i18n, profile, settings: new Settings() });
  assert.equal(returningMenu.back(), false);
  returningMenu.dispose();

  menu.dispose();
  screen.dispose();
});

test('OnlineLobbyScreen with PlayerProfile syncs name and passes displayId to create/join', () => {
  const doc = fakeDoc();
  const storage = memoryStorage([['net:player-name', 'Nick']]);
  const profile = new PlayerProfile(storage, { random: () => 0.2468 });
  const i18n = new I18n({ locale: 'zh-TW' });
  const lobby = new OnlineLobbyScreen(doc, { profile, i18n });
  assert.equal(lobby.nameInput.value, 'Nick');
  assert.equal(lobby.tagEl.textContent, '#2468');

  const calls = [];
  lobby.onTeam({
    create: (name, displayId) => calls.push(['create', name, displayId]),
    join: (name, code, displayId) => calls.push(['join', name, code, displayId]),
  });

  lobby.createButton.onclick();
  assert.deepEqual(calls.pop(), ['create', 'Nick', 'Nick#2468']);

  lobby.nameInput.value = 'Nova';
  lobby.codeInput.value = 'AB2C';
  lobby.joinButton.onclick();
  assert.deepEqual(calls.pop(), ['join', 'Nova', 'AB2C', 'Nova#2468']);
  assert.equal(profile.displayId, 'Nova#2468');
  lobby.dispose();
});

test('protocol, RoomServer, NetClient, and TeamRoomScreen carry displayId compatibly and distinguish same-name teammates', () => {
  const parser = new MessageParser();
  assert.deepEqual(
    parser.parse(JSON.stringify({ t: 'create', name: 'Nick', level: 'ch2', displayId: 'Nick#1111' })),
    { t: 'create', name: 'Nick', level: 'ch2', displayId: 'Nick#1111' },
  );
  assert.deepEqual(
    parser.parse(JSON.stringify({ t: 'create', name: 'Legacy', level: 'ch2' })),
    { t: 'create', name: 'Legacy', level: 'ch2' },
    'old clients without displayId still parse',
  );
  assert.equal(
    parser.parse(JSON.stringify({ t: 'create', name: 'Nick', level: 'ch2', displayId: 'bad-id' })),
    null,
    'malformed displayId is rejected',
  );

  // RoomServer seats two same-name players with different displayIds and one legacy player without displayId.
  const server = new RoomServer({ levels: new LevelCatalog(['ch2']) });
  const sendBox = () => {
    const inbox = [];
    return { inbox, send: text => inbox.push(JSON.parse(text)), last: () => inbox.at(-1) };
  };
  const c1 = sendBox();
  const c2 = sendBox();
  const c3 = sendBox();
  server.connect(c1);
  server.connect(c2);
  server.connect(c3);

  server.receive(c1, JSON.stringify({ t: 'create', name: 'Nick', level: 'ch2', displayId: 'Nick#1111' }));
  const code = c1.last().code;
  server.receive(c2, JSON.stringify({ t: 'join', name: 'Nick', code, displayId: 'Nick#2222' }));
  server.receive(c3, JSON.stringify({ t: 'join', name: 'Legacy', code }));

  const roomMsg = c2.last();
  assert.deepEqual(roomMsg.players, [
    { id: 'p1', name: 'Nick', displayId: 'Nick#1111' },
    { id: 'p2', name: 'Nick', displayId: 'Nick#2222' },
    { id: 'p3', name: 'Legacy' },
  ]);
  assert.ok(parseServerMessage(JSON.stringify(roomMsg)), 'client protocol accepts mixed displayId and legacy entries');
  assert.equal(parseServerMessage(JSON.stringify({ ...roomMsg, players: [{ id: 'p2', name: 'Nick', displayId: 1234 }] })), null);

  // TeamRoomScreen distinguishes same-name players by displayId and falls back to name for legacy entries.
  const view = new NetworkedSession({ you: 'p2', room: roomMsg });
  assert.equal(view.nameOf('p1'), 'Nick');
  assert.equal(view.displayIdOf('p1'), 'Nick#1111');
  assert.equal(view.displayIdOf('p3'), 'Legacy');

  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, {
    predictedAmmo: ammo => ammo,
    reloading: false,
    specOf: id => WeaponSpecs.standard().get(id),
  }).read(view);
  assert.equal(TeamRoomScreen.label(status.roster[0]), 'Nick#1111（房主）');
  assert.equal(TeamRoomScreen.label(status.roster[1]), 'Nick#2222（你）');
  assert.equal(TeamRoomScreen.label(status.roster[2]), 'Legacy');

  // Reconnect/reclaim preserves internal playerId and displayId.
  const p2Token = roomMsg.token;
  server.receive(c1, JSON.stringify({ t: 'start' }));
  server.disconnect(c2);
  const c2Rejoin = sendBox();
  server.connect(c2Rejoin);
  server.receive(c2Rejoin, JSON.stringify({ t: 'join', name: 'Nick', code, token: p2Token, displayId: 'Nick#2222' }));
  const rejoined = c2Rejoin.last();
  assert.equal(rejoined.you, 'p2');
  assert.equal(rejoined.players.find(p => p.id === 'p2').displayId, 'Nick#2222');

  // NetClient sends displayId on create, join, and automatic reconnect rejoin.
  const time = new FakeTime(0);
  const factory = socketFactory();
  const client = new NetClient({
    url: 'ws://test',
    createSocket: factory.create,
    now: time.now,
    timers: time.timers,
    reconnect: { initialDelay: 50 },
  });
  client.connect();
  factory.last.open();
  client.create('Nick', 'ch2', 'Nick#1111');
  assert.deepEqual(
    factory.last.messages.filter(m => m.t === 'create'),
    [{ t: 'create', name: 'Nick', level: 'ch2', displayId: 'Nick#1111' }],
  );
  factory.last.receive({
    t: 'room',
    code: 'AB2C',
    you: 'p1',
    host: 'p1',
    level: 'ch2',
    state: 'lobby',
    token: 't'.repeat(24),
    players: [{ id: 'p1', name: 'Nick', displayId: 'Nick#1111' }],
  });
  factory.last.drop();
  time.advance(50);
  factory.last.open();
  assert.deepEqual(
    factory.last.messages.filter(m => m.t === 'join'),
    [{ t: 'join', name: 'Nick', code: 'AB2C', token: 't'.repeat(24), displayId: 'Nick#1111' }],
  );
  client.disconnect();
});
