import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { EVENTS } from '../web/js/game/events.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';

const floor = (name, markers, objective) => ({
  name, bounds: { w: 80, d: 80 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }, { x: 2, z: 0 }], zombies: [{ x: 35, z: 35, r: 0 }] },
  objective, markers,
});
const LEVELS = {
  ground: floor('ground', [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
  ], { type: 'fuel_keycard', required: 1, total: 2, depot: 'lift' }),
  upper: floor('upper', [
    { id: 'fuel_02', type: 'fuel', x: 15, z: 0, r: 0.8 },
    { id: 'card', type: 'keycard', x: 20, z: 0, r: 0.5 },
    { id: 'elev', type: 'elevator', x: -20, z: 0, r: 1 },
  ], { type: 'fuel_keycard', required: 1, total: 2, to: 'roof' }),
  roof: floor('roof', [], undefined),
};

function setup(t, start = 'ground') {
  const sent = new Map([['p1', []], ['p2', []]]);
  const broadcasts = [];
  const room = {
    level: start, players: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }],
    broadcast: message => broadcasts.push(message), announce() {}, sendTo: (id, message) => sent.get(id).push(message),
  };
  const game = new SessionRoomGame({ loadLevel: name => LEVELS[name], now: () => 0, sessionOptions: { rng: () => 0.5 } });
  game.start(room);
  t.after(() => game.end(room));
  const step = (count = 1) => { for (let i = 0; i < count; i++) game.step(room, 0); };
  const go = (id, x, z) => { Object.assign(game.controllers.get(id), { x, z }); step(); };
  const pressE = id => game.session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  const last = id => sent.get(id).at(-1);
  const me = id => last(id).players.find(player => player.id === id);
  // Fuel in the lift on the ground floor, as the first part of the run.
  const deliver = () => { step(2); go('p1', 4.5, 0); pressE('p1'); go('p1', 0, -9); pressE('p1'); step(4); };
  return { room, game, step, go, pressE, last, me, broadcasts, deliver };
}

test('online: the line and the access flags follow the fuel, on both players', t => {
  const { step, last, deliver } = setup(t);
  step(4);
  assert.equal(last('p1').line, 'status.fuel.collect');
  assert.deepEqual(last('p1').access, { keycard: false, open: false });
  deliver();
  assert.equal(last('p1').line, 'status.keycard.find');
  assert.equal(last('p2').line, 'status.keycard.find');
});

test('online: the elevator needs the card; the card carries across floors and takes the team up', t => {
  const { room, game, step, go, pressE, last, me, broadcasts, deliver } = setup(t);
  step(4);
  assert.equal(last('p1').focus, null, 'nothing to head for before the fuel is in');
  deliver();
  assert.equal(last('p1').focus, null, 'this ground floor has no upstairs marker');
  assert.equal(game.changeLevel(room, { target: 'upper', from: 'ground' }), true);
  step(4);
  assert.equal(last('p1').line, 'status.keycard.find');
  for (const id of ['p1', 'p2']) assert.equal(last(id).focus, 'card');
  go('p2', -19, 0);
  step(4);
  assert.equal(me('p2').offer.note, 'prompt.elevator.needKeycard');
  pressE('p2');
  step(4);
  assert.equal(room.level, 'upper');

  go('p1', 19, 0);
  step(4);
  assert.equal(me('p1').offer.verb, 'prompt.keycard.take');
  pressE('p1');
  step(3);
  for (const id of ['p1', 'p2']) {
    assert.equal(last(id).line, 'status.elevator.take');
    assert.equal(last(id).focus, 'elev');
    assert.deepEqual(last(id).access, { keycard: true, open: true });
  }
  assert.ok(parseServerMessage(JSON.stringify(last('p1'))), 'the browser accepts the snapshot');

  game.changeLevel(room, { target: 'ground', from: 'upper' });
  game.changeLevel(room, { target: 'upper', from: 'ground' });
  step(2);
  assert.equal(game.session.objective.accessProgress.keycard, true, 'the card survives a trip down and back');

  go('p2', -19, 0);
  pressE('p2');
  step(1);
  assert.equal(room.level, 'roof');
  assert.deepEqual(broadcasts.at(-1), { t: 'event', name: 'level.changed', detail: { level: 'roof', from: 'upper' } });
  assert.equal(FuelProgress.fromJSON(game.objectiveCarry).complete, true);
  assert.equal(game.objectiveCarry.access.keycard, true);
});

test('online: a dead teammate refuses the ride, and a second E works once they are back', t => {
  const { room, game, step, go, pressE, deliver } = setup(t);
  deliver();
  game.changeLevel(room, { target: 'upper', from: 'ground' });
  step(2);
  go('p1', 19, 0);
  pressE('p1');
  go('p2', -19, 0);
  const mate = game.session.playerById('p1');
  const health = mate.damageable.health;
  mate.damageable.health = 0;
  const asked = [];
  const change = game.changeLevel.bind(game);
  game.changeLevel = (...args) => { const moved = change(...args); asked.push(moved); return moved; };
  pressE('p2');
  step(3);
  assert.deepEqual(asked, [false], 'the ride was asked for and refused');
  assert.equal(room.level, 'upper', 'refused, no exception');
  mate.damageable.health = health;
  pressE('p2');
  step(4);
  assert.equal(room.level, 'roof');
});

test('online: a room that never loaded the fuel cannot ride', t => {
  const { room, step, go, pressE, me } = setup(t, 'upper');
  go('p2', -19, 0);
  step(4);
  assert.equal(me('p2') === undefined ? null : me('p2').offer.note, 'prompt.elevator.needFuel');
  pressE('p2');
  step(3);
  assert.equal(room.level, 'upper');
});

test('online, shipped files: the card on 2F and then the elevator move the room to the roof', t => {
  const sent = new Map([['p1', []], ['p2', []]]);
  const room = {
    level: 'ch3_2f', players: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }],
    broadcast() {}, announce() {}, sendTo: (id, message) => sent.get(id).push(message),
  };
  let seed = 11;
  const game = new SessionRoomGame({ now: () => 0, sessionOptions: { rng: () => (seed = (seed * 16807) % 2147483647) / 2147483647 } });
  game.start(room);
  t.after(() => game.end(room));
  for (const player of game.session.context.players) player.damageable.takeDamage = () => 0;
  const step = (count = 1) => { for (let i = 0; i < count; i++) game.step(room, 0); };
  const go = (id, x, z) => { Object.assign(game.controllers.get(id), { x, z }); step(); };
  const pressE = id => game.session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  step(2);
  game.session.objective.restoreCarry({ type: 'fuel', version: 1, destroyed: [], carried: {}, required: 10, total: 20,
    delivered: Array.from({ length: 10 }, (_, i) => 'fuel_' + String(i + 1).padStart(2, '0')) }, game.session);
  go('p1', 12.4, -8.85);
  pressE('p1');
  step(1);
  go('p1', -12.7, -47.3);
  pressE('p1');
  step(1);
  assert.equal(room.level, 'ch3_roof');
  assert.equal(game.session.objective.constructor.name, 'RescueObjective');
});
