import test from 'node:test';
import assert from 'node:assert/strict';
import { SessionRoomGame, STEP_SECONDS } from '../server/game/SessionRoomGame.js';
import { parseServerMessage } from '../web/js/net/protocol.js';
import { EVENTS } from '../web/js/game/events.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';

const floor = (name, markers, objective) => ({
  name, bounds: { w: 60, d: 60 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }, { x: 2, z: 0 }], zombies: [{ x: 25, z: 25, r: 0 }] },
  objective, markers,
});
const LEVELS = {
  ground: floor('ground', [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
  ], { type: 'fuel', required: 2, total: 3, depot: 'lift' }),
  upper: floor('upper', [{ id: 'fuel_03', type: 'fuel', x: 15, z: 0, r: 0.8 }], { type: 'fuel', required: 2, total: 3 }),
  roof: floor('roof', [], undefined),
};

function setup(t) {
  const sent = new Map([['p1', []], ['p2', []]]);
  const room = {
    level: 'ground', players: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }],
    broadcast() {}, announce() {}, sendTo: (id, message) => sent.get(id).push(message),
  };
  const game = new SessionRoomGame({ loadLevel: name => LEVELS[name], now: () => 0, sessionOptions: { rng: () => 0.5 } });
  game.start(room);
  t.after(() => game.end(room));
  const step = (count = 1) => { for (let i = 0; i < count; i++) game.step(room, 0); };
  const go = (id, x, z) => { Object.assign(game.controllers.get(id), { x, z }); step(); };
  const pressE = id => game.session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  const last = id => sent.get(id).at(-1);
  return { room, game, step, go, pressE, last, sent };
}

test('online: the snapshot carries the fuel count, the prompt and the carrier\'s slower speed', t => {
  const { game, step, go, pressE, last } = setup(t);
  step(2);
  assert.deepEqual(last('p1').tally, { label: 'tally.fuel', count: 0, target: 2 });
  assert.equal(last('p1').line, 'status.fuel.collect');
  go('p1', 4.5, 0);
  step(2);
  const me = () => last('p1').players.find(player => player.id === 'p1');
  assert.equal(me().offer.verb, 'prompt.fuel.lift');
  assert.equal(me().carrying, null);
  pressE('p1');
  step(3);
  assert.equal(me().speed, game.session.objective.field.rules.carrySpeed);
  assert.equal(me().carrying, 'carry.fuel', 'the carrier\'s HUD knows the barrel is on their back');
  assert.equal(parseServerMessage(JSON.stringify(last('p1'))).players.find(player => player.id === 'p1').carrying, 'carry.fuel',
    'the browser keeps the field');
  assert.equal(last('p2').players.find(player => player.id === 'p2').carrying, null);
  assert.equal(last('p2').players.find(player => player.id === 'p2').speed, 1);
  go('p1', 0, -9);
  step(2);
  assert.equal(me().offer.verb, 'prompt.fuel.load');
  pressE('p1');
  step(2);
  assert.equal(last('p1').tally.count, 1);
  assert.equal(me().carrying, null, 'loaded: nothing on the back any more');
  assert.equal(last('p2').tally.count, 1, 'everyone sees the same count');
  assert.ok(parseServerMessage(JSON.stringify(last('p1'))), 'the browser accepts the snapshot');
});

test('online: the fuel run crosses floors with the team, the barrel still on the back', t => {
  const { room, game, step, go, pressE, last } = setup(t);
  step(2);
  go('p1', 4.5, 0);
  pressE('p1');
  go('p1', 0, -9);
  pressE('p1');                              // fuel_01 in the lift
  go('p2', 9.5, 0);
  pressE('p2');                              // fuel_02 on p2's back
  assert.equal(game.changeLevel(room, { target: 'upper', from: 'ground' }), true);
  const field = game.session.objective.field;
  assert.equal(field.delivered, 1);
  assert.equal(field.barrelOf('p2').id, 'fuel_02');
  step(3);
  assert.equal(last('p1').tally.count, 1);

  // The roof has another objective: what the team did below passes through it untouched.
  assert.equal(game.changeLevel(room, { target: 'roof', from: 'upper' }), true);
  assert.equal(FuelProgress.fromJSON(game.objectiveCarry).count, 1);
  assert.equal(game.changeLevel(room, { target: 'ground', from: 'roof' }), true);
  assert.equal(game.session.objective.field.delivered, 1);
  assert.equal(game.session.objective.field.barrelOf('p2').id, 'fuel_02');

  // A team that starts the level again starts the run again.
  game.end(room);
  game.start(room);
  assert.equal(game.objectiveCarry, null);
  assert.equal(game.session.objective.field.delivered, 0);
});
