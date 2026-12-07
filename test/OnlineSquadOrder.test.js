import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MessageParser } from '../server/protocol/ClientMessages.js';
import { ActionRegistry } from '../server/game/actions/ActionRegistry.js';
import { OrderAction } from '../web/js/seat/actions/OrderAction.js';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { RoomSquadOrder } from '../server/game/RoomSquadOrder.js';
import { SquadOrder } from '../web/js/bots/SquadOrder.js';
import { OrderedGoal } from '../web/js/bots/OrderedGoal.js';
import { ACTION_KINDS, parseServerMessage } from '../web/js/net/protocol.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));

/** A room stand-in: one person (p1), then `bots` AI seats, then `people` - 1 more people. */
function fakeRoom({ bots = 2, people = 1 } = {}) {
  const players = [{ id: 'p1', name: 'Ann' }];
  for (let i = 0; i < bots; i++) players.push({ id: `p${players.length + 1}`, name: `AI ${i + 1}`, bot: true });
  for (let i = 1; i < people; i++) players.push({ id: `p${players.length + 1}`, name: `Person ${i + 1}` });
  const sent = [];
  return { level: 'ch2', players, sent, broadcast() {}, announce() {}, sendTo(id, message) { sent.push([id, message]); } };
}

function newGame(t) {
  const clock = { ms: 1_000_000 };
  const game = new SessionRoomGame({
    now: () => clock.ms, loadLevel: () => ch2, sessionOptions: { rng: () => 0.5 }, startGraceSeconds: 600,
    bots: { randomFor: () => () => 0.5 },
  });
  t.after(() => game.end());
  return { game, clock };
}

/** Starts the room's game and lets one step turn the start request into play. */
function play(game, room) {
  game.start(room);
  game.session.update(0);
  assert.equal(game.session.state, 'playing');
}

const order = (game, room, id = 'p1') => game.action(room, id, { t: 'action', kind: 'order', seq: 1, at: 0 });
const record = (game, id) => game.writer.frame(game.session, { tick: 1, time: 0 }).players.find(p => p.id === id);

test('the order action needs only seq and at; the browser may send it (G79)', () => {
  const parser = new MessageParser();
  assert.deepEqual(parser.parse(JSON.stringify({ t: 'action', kind: 'order', seq: 4, at: 1200 })),
    { t: 'action', kind: 'order', seq: 4, at: 1200 });
  assert.equal(parser.parse(JSON.stringify({ t: 'action', kind: 'order', at: 1200 })), null, 'no seq');
  assert.equal(parser.parse(JSON.stringify({ t: 'action', kind: 'orders', seq: 4, at: 1200 })), null);
  assert.ok(ACTION_KINDS.includes('order'));
  assert.ok(ActionRegistry.standard().has('order'));
});

test('OrderAction hands the seat to its squadOrder; a seat without one (single player) ignores it', () => {
  const seen = [];
  const seat = { playerId: 'p1', message: { kind: 'order' }, squadOrder: { toggle: s => seen.push(s) } };
  new OrderAction().handle(seat);
  assert.deepEqual(seen, [seat]);
  assert.doesNotThrow(() => ActionRegistry.standard().dispatch({ playerId: 'p1', message: { kind: 'order' } }));
});

test('every AI brain of the room obeys the room’s order, which starts as follow', t => {
  const { game } = newGame(t);
  play(game, fakeRoom());
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW);
  for (const brain of game.squad.brains.values()) {
    assert.equal(brain.order, game.squadOrder.order);
    assert.ok(brain.goal instanceof OrderedGoal);
  }
});

test('a person’s order makes every AI hold where it stands; the next one sends them following again', t => {
  const { game, clock } = newGame(t);
  const room = fakeRoom();
  play(game, room);
  const p2 = game.controllers.get('p2');
  const p3 = game.controllers.get('p3');
  p2.x = 4; p2.z = -3; p2.yaw = 1;
  p3.x = -2; p3.z = 7; p3.yaw = 0.5;
  order(game, room);
  assert.equal(game.squadOrder.kind, SquadOrder.HOLD);
  const slots = [...game.squad.brains.entries()].map(([id, brain]) => [id, brain.slot]);
  assert.deepEqual(slots, [['p2', 0], ['p3', 1]]);
  assert.deepEqual(game.squadOrder.order.spotFor(0), { x: 4, z: -3, yaw: 1 });
  assert.deepEqual(game.squadOrder.order.spotFor(1), { x: -2, z: 7, yaw: 0.5 });
  assert.equal(record(game, 'p2').order, 'hold');
  assert.equal(record(game, 'p3').order, 'hold');
  assert.equal(record(game, 'p1').order, undefined, 'a person is never told anything');

  order(game, room);
  assert.equal(game.squadOrder.kind, SquadOrder.HOLD, 'a second G at once (a held key, two people together) is ignored');
  clock.ms += RoomSquadOrder.COOLDOWN_MS;
  order(game, room);
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW);
  assert.equal(game.squadOrder.order.spotFor(0), null);
  assert.equal(record(game, 'p2').order, 'follow');
});

test('any person may give the order; an AI seat, a downed or dead person cannot', t => {
  const { game, clock } = newGame(t);
  const room = fakeRoom({ bots: 1, people: 2 });
  play(game, room);
  order(game, room, 'p2');
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW, 'the AI seat itself');
  game.session.playerById('p1').downed = true;
  order(game, room, 'p1');
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW, 'downed');
  game.session.playerById('p3').pin = { id: 'enemy-1' };
  order(game, room, 'p3');
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW, 'pinned');
  game.session.playerById('p3').pin = null;
  order(game, room, 'p3');
  assert.equal(game.squadOrder.kind, SquadOrder.HOLD, 'the second person');
  clock.ms += RoomSquadOrder.COOLDOWN_MS;
  game.session.playerById('p1').downed = false;
  order(game, room, 'p1');
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW, 'the first person, back up');
});

test('a room without AI seats ignores the order and its snapshots stay as before', t => {
  const { game } = newGame(t);
  const room = fakeRoom({ bots: 0, people: 2 });
  play(game, room);
  order(game, room);
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW);
  for (const player of game.writer.frame(game.session, { tick: 1, time: 0 }).players) assert.equal('order' in player, false);
});

test('a room whose people never give the order sends no order field', t => {
  const { game } = newGame(t);
  const room = fakeRoom();
  play(game, room);
  game.tick(room, 0.2);
  const snapshots = room.sent.filter(([, message]) => message.t === 'snapshot');
  assert.ok(snapshots.length > 0);
  for (const [, snapshot] of snapshots) for (const player of snapshot.players) assert.equal('order' in player, false);
});

test('every person’s snapshot carries the order (so a late or rejoined page reads it), and the browser accepts it', t => {
  const { game } = newGame(t);
  const room = fakeRoom({ bots: 1, people: 2 });
  play(game, room);
  order(game, room);
  game.sendSnapshots(room, 0);
  const sent = room.sent.filter(([, message]) => message.t === 'snapshot');
  assert.deepEqual(sent.map(([id]) => id), ['p1', 'p3'], 'the AI seat has no screen');
  for (const [, snapshot] of sent) {
    assert.equal(snapshot.players.find(p => p.id === 'p2').order, 'hold');
    assert.ok(parseServerMessage(JSON.stringify(snapshot)));
  }
});

test('a new level starts the squad following again, and the order of a page still on the old floor is ignored', t => {
  const { game, clock } = newGame(t);
  const room = fakeRoom();
  play(game, room);
  order(game, room);
  const before = game.squadOrder;
  assert.equal(game.changeLevel(room, { target: 'ch2', from: null }), true);
  assert.notEqual(game.squadOrder, before);
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW);
  for (const brain of game.squad.brains.values()) assert.equal(brain.order, game.squadOrder.order, 'the new floor’s brains obey the new order');
  assert.equal(record(game, 'p2').order, undefined);
  clock.ms += RoomSquadOrder.COOLDOWN_MS;
  order(game, room);
  assert.equal(game.squadOrder.kind, SquadOrder.FOLLOW, 'p1 still shows the old floor');
  game.memberBack(room, 'p1');
  game.session.update(0);
  order(game, room);
  assert.equal(game.squadOrder.kind, SquadOrder.HOLD);
});

test('RoomSquadOrder: only while the game runs; spots by slot; brains built with the given createBrain', () => {
  const orders = new RoomSquadOrder({ cooldownMs: 0 });
  const me = { damageable: { alive: true }, downed: false, pinned: false };
  const ai = {};
  const session = { state: 'lobby', playerById: id => ({ p1: me, p3: ai })[id] };
  const squad = { ids: ['p3'], has: id => id === 'p3', brains: new Map([['p3', { slot: 1 }]]) };
  const controllers = new Map([['p3', { x: 1, z: 2, yaw: 3 }]]);
  const seat = { session, squad, controllers, playerId: 'p1', now: 0 };
  assert.equal(orders.toggle(seat), null, 'lobby');
  session.state = 'game-over';
  assert.equal(orders.toggle(seat), null, 'result screen');
  session.state = 'wave-break';
  me.damageable.alive = false;
  assert.equal(orders.toggle(seat), null, 'dead');
  me.damageable.alive = true;
  assert.equal(orders.toggle({ ...seat, squad: null }), null, 'no squad');
  assert.equal(orders.toggle(seat), 'hold');
  assert.equal(orders.order.spotFor(0), null, 'the AI that left keeps its slot empty');
  assert.deepEqual(orders.order.spotFor(1), { x: 1, z: 2, yaw: 3 });
  assert.equal(ai.order, 'hold');

  const built = [];
  const options = orders.botOptions({ skill: 'expert', createBrain: o => { built.push(o); return { slot: o.slot, goal: { level: null } }; } });
  assert.equal(options.skill, 'expert');
  const brain = options.createBrain({ slot: 0 });
  assert.equal(built.length, 1);
  assert.equal(brain.order, orders.order);
  assert.ok(brain.goal instanceof OrderedGoal);
});
