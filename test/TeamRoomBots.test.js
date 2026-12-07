import test from 'node:test';
import assert from 'node:assert/strict';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ReadyRoomScreen } from '../web/js/ui/hud/ReadyRoomScreen.js';
import { SeatCard } from '../web/js/ui/hud/menu/SeatCard.js';
import { TeamSeats } from '../web/js/ui/hud/logic/TeamSeats.js';
import { HeroLineup } from '../web/js/ui/hud/logic/HeroLineup.js';
import { I18n } from '../web/js/i18n/I18n.js';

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

function status(view) {
  return new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
}

const lobby = (you, players, state = 'lobby') => status(new NetworkedSession({ you, room: {
  t: 'room', code: 'AB2C', you, host: 'p1', level: 'ch1', state, players } }));

const withBot = [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }];

test('TeamSeats.arrange carries the player id and the bot flag; canAddBot counts the free seats', () => {
  const seats = TeamSeats.arrange([{ id: 'p1', name: 'Ann', you: true }, { id: 'p2', name: 'AI 1', bot: true }]);
  assert.deepEqual(seats.map(seat => [seat.id, seat.bot]), [['p1', false], ['p2', true], [null, false]]);
  assert.equal(TeamSeats.canAddBot([{}, {}]), true);
  assert.equal(TeamSeats.canAddBot([{}, {}, {}]), false);
  assert.equal(TeamSeats.canAddBot(null), true);
});

test('SeatCard tags an AI seat and offers 「移除」 only when removable', () => {
  const i18n = new I18n({ locale: 'zh-TW' });
  const card = new SeatCard({ createElement: fakeNode }, 2);
  const seat = { slot: 2, state: 'mate', name: 'AI 1', host: false, id: 'p2', bot: true };
  assert.equal(SeatCard.describe(seat, i18n).bot, 'AI');
  assert.equal(SeatCard.describe({ ...seat, bot: false }, i18n).bot, '');
  const removed = [];
  card.onRemove(id => removed.push(id));
  card.show(seat, i18n, 'AI 1（AI 隊友）');
  assert.equal(card.bot.hidden, false);
  assert.equal(card.removeButton.hidden, true, 'not removable by default');
  card.show(seat, i18n, 'AI 1（AI 隊友）', { removable: true });
  assert.equal(card.removeButton.hidden, false);
  assert.equal(card.removeButton.textContent, '移除');
  assert.equal(card.removeButton.attributes['aria-label'], '移除 AI 1');
  card.removeButton.onclick();
  assert.deepEqual(removed, ['p2']);
  card.show({ slot: 2, state: 'empty', name: '', host: false }, i18n, '', { removable: false });
  assert.equal(card.bot.hidden, true);
});

test('the host sees 「新增 AI 隊友」 in the lobby until the room is full, and 「移除」 on the AI seat', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  const added = [];
  const removed = [];
  screen.onAddBot(() => added.push('add'));
  screen.onRemoveBot(id => removed.push(id));
  screen.sync(lobby('p1', [{ id: 'p1', name: 'Ann' }]));
  assert.equal(screen.addBotButton.hidden, false);
  assert.equal(screen.addBotButton.textContent, '新增 AI 隊友');
  assert.equal(screen.botNote.hidden, false);
  screen.addBotButton.onclick();
  assert.deepEqual(added, ['add']);

  screen.sync(lobby('p1', withBot));
  assert.deepEqual(screen.seats.map(seat => seat.removeButton.hidden), [true, false, true]);
  assert.deepEqual(screen.seats.map(seat => seat.bot.hidden), [true, false, true]);
  assert.equal(screen.seats[1].el.attributes['aria-label'], 'AI 1（AI 隊友）');
  screen.seats[1].removeButton.onclick();
  assert.deepEqual(removed, ['p2']);

  screen.sync(lobby('p1', [...withBot, { id: 'p3', name: 'AI 2', bot: true }]));
  assert.equal(screen.addBotButton.hidden, true, 'three seats are taken');
});

test('a guest, a starting room and a regrouping room have no AI buttons', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  screen.sync(lobby('p2', [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }]));
  assert.equal(screen.addBotButton.hidden, true, 'not the host');
  assert.equal(screen.botNote.hidden, true);
  screen.sync(lobby('p1', withBot));
  assert.equal(screen.seats[1].removeButton.hidden, false);
  screen.sync(lobby('p2', withBot.map(p => ({ ...p })).concat([{ id: 'p3', name: 'Bo' }].slice(0, 0))));
  assert.deepEqual(screen.seats.map(seat => seat.removeButton.hidden), [true, true, true], 'the guest never removes');
  const starting = lobby('p1', [{ id: 'p1', name: 'Ann' }], 'playing');
  assert.equal(starting.state, 'starting');
  screen.sync(starting);
  assert.equal(screen.addBotButton.hidden, true);
  assert.equal(screen.addBotButton.disabled, true);
});

test('the AI buttons and the note follow the language', () => {
  const i18n = new I18n({ locale: 'zh-TW' });
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { i18n });
  screen.sync(lobby('p1', withBot));
  i18n.setLocale('en');
  assert.equal(screen.addBotButton.textContent, 'Add AI Teammate');
  assert.match(screen.botNote.textContent, /^AI teammates follow you/);
  assert.equal(screen.seats[1].removeButton.textContent, 'Remove');
  assert.equal(screen.seats[1].el.attributes['aria-label'], 'AI 1 (AI teammate)');
});

test('the ready room counts the AI as ready and has no AI buttons', () => {
  const players = [{ id: 'p1', name: 'Ann', hero: 'A' }, { id: 'p2', name: 'AI 1', bot: true, ready: true, hero: 'B' }];
  const read = lobby('p1', players, 'regroup');
  assert.equal(read.state, 'team-regroup');
  const description = ReadyRoomScreen.describe(read);
  assert.equal(description.hint, '1/2 人準備好了，按「準備」');
  const screen = new ReadyRoomScreen({ createElement: fakeNode });
  screen.sync(read);
  assert.equal(screen.addBotButton.hidden, true);
  assert.deepEqual(screen.seats.map(seat => seat.removeButton.hidden), [true, true, true]);
});

test('HeroLineup waits for the people only', () => {
  const roster = [{ id: 'p1', name: 'Ann', you: true, hero: 'B' }, { id: 'p2', name: 'AI 1', bot: true, hero: null },
    { id: 'p3', name: 'Cy', hero: null }];
  assert.deepEqual(HeroLineup.waitingFor(roster), ['Cy']);
  assert.equal(HeroLineup.complete(roster), false);
  roster[2].hero = 'C';
  assert.deepEqual(HeroLineup.waitingFor(roster), []);
  assert.equal(HeroLineup.complete(roster), true, 'the AI gets what is left');
  assert.equal(HeroLineup.complete([{ id: 'p2', bot: true }]), false, 'no person: nothing to wait for either');
});
