import test from 'node:test';
import assert from 'node:assert/strict';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ReadyRoomScreen } from '../web/js/ui/hud/ReadyRoomScreen.js';
import { HeroSelectScreen } from '../web/js/ui/hud/HeroSelectScreen.js';
import { ConnectionScreen } from '../web/js/ui/hud/ConnectionScreen.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { teamErrorText } from '../web/js/net/teamErrors.js';
import { I18n } from '../web/js/i18n/I18n.js';

const regrouped = { t: 'room', code: 'AB2C', you: 'p2', host: 'p1', level: 'ch1', state: 'regroup',
  players: [{ id: 'p1', name: 'Ann', hero: 'A' }, { id: 'p2', name: 'Bo', hero: 'B' }] };

function status(view) {
  return new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
}

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', disabled: false, children: [], attributes: {}, onclick: null,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    remove() {},
    focus() {},
  };
  return node;
}

test('a room in regroup is the page state team-regroup, and the roster says who is ready', () => {
  const message = { ...regrouped, players: [{ ...regrouped.players[0], ready: true }, regrouped.players[1]] };
  assert.deepEqual(parseServerMessage(JSON.stringify(message)), message);
  assert.equal(parseServerMessage(JSON.stringify({ ...message, players: [{ id: 'p2', name: 'Bo', ready: 'yes' }] })), null);
  const view = new NetworkedSession({ you: 'p2', room: message });
  assert.equal(view.state, 'team-regroup');
  assert.equal(view.canMove, false);
  assert.equal(view.canRestart, false, 'the result screen is gone');
  assert.deepEqual([view.isReady('p1'), view.isReady('p2')], [true, false]);
  const read = status(view);
  assert.equal(read.ready, false);
  assert.deepEqual(read.roster.map(player => player.ready ?? false), [true, false]);
  assert.deepEqual(read.roster.map(player => player.hero), ['A', 'B'], 'the heroes are kept');
  view.applyRoom({ ...regrouped, state: 'playing' });
  assert.equal(view.state, 'starting', 'everyone was ready: the game is starting again');
  assert.equal(view.isReady('p1'), false);
});

test('only the ready screen shows while the team regroups; everyone has the 準備 button', () => {
  const view = new NetworkedSession({ you: 'p2', room: regrouped });
  const read = status(view);
  assert.equal(TeamRoomScreen.describe(read), null);
  assert.equal(HeroSelectScreen.describe(read), null);
  assert.equal(ConnectionScreen.describe(read), null);
  const description = ReadyRoomScreen.describe(read);
  assert.equal(description.title, 'AB2C');
  assert.equal(description.action, '準備');
  assert.equal(description.hint, '0/2 人準備好了，按「準備」');
  assert.equal(ReadyRoomScreen.describe(status(new NetworkedSession({ you: 'p2', room: { ...regrouped, state: 'lobby' } }))), null);

  const screen = new ReadyRoomScreen({ createElement: fakeNode });
  assert.equal(screen.el.classList.contains('hud-team-screen'), true, 'it looks like the team room');
  const said = [];
  screen.onReady(ready => said.push(ready));
  screen.onStart(() => said.push('start'));
  screen.sync(read);
  assert.equal(screen.el.hidden, false);
  assert.equal(screen.button.hidden, false, 'a guest gets the button too: nobody waits for the host');
  assert.equal(screen.hint.classList.contains('is-waiting'), false);
  screen.button.onclick();
  assert.deepEqual(said, [true]);

  view.applyRoom({ ...regrouped, players: [regrouped.players[0], { ...regrouped.players[1], ready: true }] });
  const ready = status(view);
  screen.sync(ready);
  assert.equal(screen.button.textContent, '取消準備');
  assert.equal(screen.hint.textContent, '1/2 人準備好了，等隊友…');
  assert.equal(screen.hint.classList.contains('is-waiting'), true);
  assert.deepEqual(screen.seats.map(seat => seat.ready.textContent), ['', '準備好了', '']);
  assert.deepEqual(screen.seats.map(seat => seat.ready.hidden), [true, false, true]);
  assert.equal(screen.seats[1].el.attributes['aria-label'], 'Bo（你）（準備好了）');
  screen.button.onclick();
  assert.deepEqual(said, [true, false], 'pressed again: not ready any more');
});

test('the ready screen speaks English, and the new refusals have words', () => {
  const i18n = new I18n();
  i18n.setLocale('en');
  const view = new NetworkedSession({ you: 'p2', room: regrouped });
  const description = ReadyRoomScreen.describe(status(view), i18n);
  assert.equal(description.action, 'Ready');
  assert.equal(description.hint, '0/2 ready. Press Ready');
  for (const code of ['not-over', 'not-regrouping', 'regrouping']) {
    assert.doesNotMatch(teamErrorText(code, i18n), /\(/, `${code} has its own sentence`);
    assert.notEqual(teamErrorText(code, new I18n()), teamErrorText('generic-' + code, new I18n()));
  }
});
