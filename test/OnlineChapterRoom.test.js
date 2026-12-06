import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomServer } from '../server/RoomServer.js';
import { LevelCatalog } from '../server/rooms/LevelCatalog.js';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ChapterChoice } from '../web/js/ui/hud/logic/ChapterChoice.js';
import { TeamLinks } from '../web/js/net/TeamLinks.js';
import { FakeMember } from './support/FakeMember.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null, style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener() {},
    remove() {},
    focus() {},
    select() {},
  };
  return node;
}

function assertEveryMessageParses(...connections) {
  for (const connection of connections) {
    for (const message of connection.sent) {
      assert.deepEqual(parseServerMessage(JSON.stringify(message)), message, `${connection.label}: ${message.t}`);
    }
  }
}

test('a host creates a chapter room, the invite link brings a guest in, and both play that chapter', t => {
  const clock = { ms: 1_000_000 };
  const now = () => clock.ms;
  const games = [];
  const server = new RoomServer({ now, levels: LevelCatalog.fromDirectory(),
    createGame: () => { const g = new SessionRoomGame({ now, sessionOptions: { rng: () => 0.5 } }); games.push(g); return g; } });
  t.after(() => { for (const g of games) g.end(); });
  const send = (connection, message) => server.receive(connection, JSON.stringify(message));
  const connect = label => { const connection = new FakeMember(label); server.connect(connection); return connection; };
  const run = steps => { for (let i = 0; i < steps; i++) { clock.ms += STEP_SECONDS * 1000; server.tick(STEP_SECONDS); } };

  // 1. The host creates a ch3 room.
  const host = connect('host');
  send(host, { t: 'create', name: 'Ann', level: 'ch3' });
  assert.equal(host.ofType('room').at(-1).level, 'ch3');
  assert.equal(host.ofType('room').at(-1).state, 'lobby');

  // 2. The host's team room names the chapter and offers the invite link.
  const view = new NetworkedSession({ you: host.ofType('room').at(-1).you, room: host.ofType('room').at(-1) });
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { invite: { href: () => 'http://localhost:8787/web/index.html?level=ch3&play=1' } });
  screen.sync(status);
  assert.equal(screen.chapterLine.textContent, '章節：第 3 章　總部救人');
  const link = screen.invite.link;
  assert.ok(link);

  // 3. The guest opens the link: its page level and code are in the URL, and the join lands in the same room.
  const url = new URL(link);
  const code = url.searchParams.get('join');
  assert.equal(url.searchParams.get('level'), 'ch3');
  const guest = connect('guest');
  send(guest, { t: 'join', name: 'Bo', code });
  const joined = guest.ofType('room').at(-1);
  assert.equal(joined.level, 'ch3');
  assert.equal(joined.players.length, 2);

  // 4. The host starts: both get snapshots of ch3.
  send(host, { t: 'start' });
  assert.equal(host.ofType('room').at(-1).state, 'playing');
  run(10);
  for (const member of [host, guest]) {
    assert.ok(member.ofType('snapshot').length > 0, member.label);
    assert.equal(member.ofType('room').at(-1).level, 'ch3', 'snapshots carry no level; the room message does');
  }

  // 5. A level that does not exist is refused.
  const third = connect('third');
  send(third, { t: 'create', name: 'Cy', level: 'nope' });
  assert.equal(third.ofType('error').at(-1).code, 'bad-level');

  // 6. Everything sent round-trips through the browser's parser.
  assertEveryMessageParses(host, guest, third);

  // 7. A page on another chapter first opens the chosen one; that page then sends this level.
  assert.equal(TeamLinks.openLevel('http://localhost:8787/web/index.html?level=ch1&play=1', 'ch3'),
    'http://localhost:8787/web/index.html?level=ch3&play=1');
  const choice = new ChapterChoice(undefined, 'ch1');
  choice.choose('ch3');
  assert.equal(choice.level, 'ch3');
});
