import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { FuelObjective } from '../web/js/game/objectives/FuelObjective.js';
import { FuelKeycardObjective } from '../web/js/game/objectives/FuelKeycardObjective.js';
import { AccessProgress } from '../web/js/game/access/AccessProgress.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';

const STEP = 1 / 30;
const OBJECTIVE = { type: 'fuel_keycard', required: 1, total: 2, depot: 'lift', to: 'roof' };
const floor = (extra = {}) => ({
  name: 'keycard-test',
  bounds: { w: 80, d: 80 },
  colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }, { x: 2, z: 0 }], zombies: [{ x: 35, z: 35, r: 0 }] },
  objective: OBJECTIVE,
  markers: [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
    { id: 'card', type: 'keycard', x: 20, z: 0, r: 0.5 },
    { id: 'elev', type: 'elevator', x: -20, z: 0, r: 1 },
  ],
  ...extra,
});

function run(level = floor(), ids = ['p1', 'p2']) {
  const controllers = new Map(ids.map((id, index) => [id, { x: index * 2, z: 0, yaw: 0 }]));
  const session = createSession(level, { players: ids.map(id => ({ id, controller: controllers.get(id) })) });
  session.start();
  session.update(STEP);
  const seen = [];
  for (const name of [EVENTS.KEYCARD_TAKEN, EVENTS.ELEVATOR_CALLED]) session.context.events.on(name, detail => seen.push([name, detail]));
  const go = (id, x, z) => { Object.assign(controllers.get(id), { x, z }); session.update(STEP); };
  const pressE = id => session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  const offer = id => session.pickups.offerFor(session.playerById(id), {});
  const deliver = id => { go(id, 4.5, 0); pressE(id); go(id, 0, -9); pressE(id); session.update(STEP); };
  return { session, go, pressE, offer, deliver, seen, objective: session.objective };
}

const COMPLETE_FUEL = { type: 'fuel', version: 1, delivered: ['fuel_01'], destroyed: [], carried: {}, required: 1, total: 2 };

test('Objectives builds a FuelKeycardObjective, still a FuelObjective; fuel stays plain', () => {
  const level = floor();
  const objective = Objectives.standard().create(level.objective, level);
  assert.ok(objective instanceof FuelKeycardObjective && objective instanceof FuelObjective);
  const plain = Objectives.standard().create({ type: 'fuel', required: 1, total: 2 }, level);
  assert.equal(plain instanceof FuelKeycardObjective, false);
  assert.ok(plain instanceof FuelObjective);
});

test('the top line goes fuel, find the card, take the elevator; the tally stays the fuel count', t => {
  const { session, go, pressE, deliver, objective } = run();
  t.after(() => session.dispose());
  assert.equal(objective.statusLine, 'status.fuel.collect');
  deliver('p1');
  assert.equal(objective.statusLine, 'status.keycard.find');
  assert.deepEqual(objective.tally, { label: 'tally.fuel', count: 1, target: 1 });
  go('p1', 19, 0);
  pressE('p1');
  assert.equal(objective.statusLine, 'status.elevator.take');
  assert.deepEqual(objective.tally, { label: 'tally.fuel', count: 1, target: 1 });
});

test('before the fuel is in, the card and the elevator only show notes', t => {
  const { session, go, pressE, offer, seen, objective } = run();
  t.after(() => session.dispose());
  go('p1', 19, 0);
  assert.equal(offer('p1').note, 'prompt.keycard.fuelFirst');
  pressE('p1');
  assert.equal(objective.accessProgress.keycard, false);
  go('p1', -19, 0);
  assert.equal(offer('p1').note, 'prompt.elevator.needFuel');
  pressE('p1');
  assert.equal(objective.takeDeparture(), null);
  assert.deepEqual(seen, []);
});

test('with fuel but no card the elevator says it needs the card and does nothing', t => {
  const { session, go, pressE, offer, deliver, objective } = run();
  t.after(() => session.dispose());
  deliver('p1');
  go('p1', -19, 0);
  assert.equal(offer('p1').note, 'prompt.elevator.needKeycard');
  pressE('p1');
  assert.equal(objective.takeDeparture(), null);
});

test('one player takes the card for the team', t => {
  const { session, go, pressE, offer, deliver, seen } = run();
  t.after(() => session.dispose());
  deliver('p1');
  go('p1', 19, 0);
  pressE('p1');
  assert.deepEqual(seen, [[EVENTS.KEYCARD_TAKEN, { ownerId: 'p1', keycardId: 'card' }]]);
  go('p2', -19, 0);
  assert.equal(offer('p2').verb, 'prompt.elevator.ride');
});

test('riding stores one departure and says so', t => {
  const { session, go, pressE, deliver, seen, objective } = run();
  t.after(() => session.dispose());
  deliver('p1');
  go('p1', 19, 0);
  pressE('p1');
  go('p2', -19, 0);
  pressE('p2');
  assert.deepEqual(seen[1], [EVENTS.ELEVATOR_CALLED, { ownerId: 'p2', target: 'roof' }]);
  assert.deepEqual(objective.takeDeparture(), { target: 'roof' });
  assert.equal(objective.takeDeparture(), null);
});

test('carryState keeps the fuel fields and adds the card', t => {
  const { session, go, pressE, deliver, objective } = run();
  t.after(() => session.dispose());
  deliver('p1');
  go('p1', 19, 0);
  pressE('p1');
  const state = objective.carryState();
  assert.deepEqual(state.access, { version: 1, keycard: true, by: 'p1' });
  assert.equal(FuelProgress.fromJSON(state).complete, true);
});

test('the card carries to a floor without markers and back', t => {
  const upper = run();
  t.after(() => upper.session.dispose());
  upper.deliver('p1');
  upper.go('p1', 19, 0);
  upper.pressE('p1');
  const state = JSON.parse(JSON.stringify(upper.objective.carryState()));
  const bare = floor({ objective: { type: 'fuel_keycard', required: 1, total: 2 }, markers: [{ id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 }] });
  const ground = run(bare);
  t.after(() => ground.session.dispose());
  ground.objective.restoreCarry(state, ground.session);
  assert.equal(ground.objective.statusLine, 'status.elevator.take');
  assert.equal(ground.objective.interactions.length, 1);
  const back = run();
  t.after(() => back.session.dispose());
  back.objective.restoreCarry(ground.objective.carryState(), back.session);
  assert.equal(back.objective.accessProgress.keycard, true);
});

test('a plain fuel state or another kind leaves the card not taken', t => {
  const { session, objective } = run();
  t.after(() => session.dispose());
  objective.restoreCarry(COMPLETE_FUEL, session);
  assert.equal(objective.complete, true);
  assert.equal(objective.accessProgress.keycard, false);
  objective.restoreCarry({ type: 'hold', seconds: 3 }, session);
  assert.equal(objective.accessProgress.keycard, false);
  objective.restoreCarry(null, session);
  assert.equal(objective.accessProgress.keycard, false);
});

test('focus: nothing before the fuel, then the card, then the lift (the same marker objects)', t => {
  const { session, go, pressE, deliver, objective } = run();
  t.after(() => session.dispose());
  const [card, elev] = ['card', 'elev'].map(id => session.context.level.markers.find(m => m.id === id));
  assert.equal(objective.focus, null);
  assert.equal(objective.hintTarget(session.context.level), null);
  deliver('p1');
  assert.equal(objective.focus, 'card');
  assert.equal(objective.hintTarget(session.context.level), card);
  go('p1', 19, 0);
  pressE('p1');
  assert.equal(objective.focus, 'elev');
  assert.equal(objective.hintTarget(session.context.level), elev);
});

const upFloor = () => floor({
  markers: [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
    { id: 'up', type: 'exit', x: -20, z: 0, r: 0.8 },
  ],
});

test('a floor with no card or lift but an upstairs sends the team to the stairs', t => {
  const { session, objective } = run(upFloor());
  t.after(() => session.dispose());
  const up = session.context.level.markers.find(m => m.id === 'up');
  const upObjective = new FuelKeycardObjective({ ...OBJECTIVE, upstairs: 'up' }, session.context.level);
  assert.equal(upObjective.statusLine, 'status.fuel.collect');
  assert.equal(upObjective.focus, null);
  upObjective.restoreCarry(COMPLETE_FUEL, session);
  assert.equal(upObjective.focus, 'up');
  assert.equal(upObjective.hintTarget(session.context.level), up);
  assert.equal(upObjective.statusLine, 'status.keycard.upstairs');
  upObjective.restoreCarry({ ...COMPLETE_FUEL, access: AccessProgress.NONE.withKeycard('p1').toJSON() }, session);
  assert.equal(upObjective.statusLine, 'status.elevator.upstairs');
  assert.equal(upObjective.focus, 'up');
  assert.equal(objective.statusLine, 'status.fuel.collect');
});

test('the block of the way upstairs is locked until the lift is full; other blocks and floors without an upstairs are not', t => {
  const { session, objective } = run(upFloor());
  t.after(() => session.dispose());
  const upObjective = new FuelKeycardObjective({ ...OBJECTIVE, upstairs: 'up' }, session.context.level);
  assert.equal(upObjective.exitLock('up'), 'prompt.clearWay.needFuel');
  assert.equal(upObjective.exitLock('to_somewhere_else'), null);
  assert.equal(objective.exitLock('up'), null, 'no upstairs in the level data: nothing is locked');
  upObjective.restoreCarry(COMPLETE_FUEL, session);
  assert.equal(upObjective.exitLock('up'), null);
  const named = new FuelKeycardObjective({ ...OBJECTIVE, upstairs: 'up', upLockNote: 'prompt.other' }, session.context.level);
  assert.equal(named.exitLock('up'), 'prompt.other');
});

test('a floor with no upstairs keeps the find and take lines', t => {
  const { session, deliver, go, pressE, objective } = run();
  t.after(() => session.dispose());
  deliver('p1');
  assert.equal(objective.statusLine, 'status.keycard.find');
  go('p1', 19, 0);
  pressE('p1');
  assert.equal(objective.statusLine, 'status.elevator.take');
});

test('a bad level throws', () => {
  const level = floor();
  const noTo = { ...level, objective: { ...OBJECTIVE, to: undefined } };
  assert.throws(() => new FuelKeycardObjective(noTo.objective, level), /needs "to"/);
  const two = { markers: [...level.markers, { id: 'card2', type: 'keycard', x: 1, z: 1, r: 1 }] };
  assert.throws(() => new FuelKeycardObjective(OBJECTIVE, two), TypeError);
  const lifts = { markers: [...level.markers, { id: 'elev2', type: 'elevator', x: 1, z: 1, r: 1 }] };
  assert.throws(() => new FuelKeycardObjective(OBJECTIVE, lifts), TypeError);
  assert.throws(() => new FuelKeycardObjective({ ...OBJECTIVE, upstairs: 'nowhere' }, level), /Upstairs marker "nowhere"/);
});

test('accessStatus is open only after the fuel and the card', t => {
  const { session, go, pressE, deliver, objective } = run();
  t.after(() => session.dispose());
  assert.deepEqual({ ...objective.accessStatus }, { keycard: false, open: false });
  deliver('p1');
  assert.deepEqual({ ...objective.accessStatus }, { keycard: false, open: false });
  go('p1', 19, 0);
  pressE('p1');
  assert.deepEqual({ ...objective.accessStatus }, { keycard: true, open: true });
});

test('dispose clears a pending departure', t => {
  const { session, go, pressE, deliver, objective } = run();
  deliver('p1');
  go('p1', 19, 0);
  pressE('p1');
  go('p2', -19, 0);
  pressE('p2');
  session.dispose();
  assert.equal(objective.takeDeparture(), null);
  t.diagnostic('disposed');
});

test('a carrier at the card or the elevator uses those first; elsewhere E sets the barrel down', t => {
  const { session, go, pressE, offer, deliver, objective } = run();
  t.after(() => session.dispose());
  go('p2', 9.5, 0);
  pressE('p2');
  assert.equal(objective.field.barrelOf('p2').id, 'fuel_02');
  deliver('p1');
  go('p2', 19, 0);
  assert.equal(offer('p2').verb, 'prompt.keycard.take', 'the card comes before setting down');
  pressE('p2');
  assert.equal(objective.accessProgress.keycard, true);
  assert.ok(objective.field.barrelOf('p2'), 'still carrying');
  go('p2', -19, 0);
  assert.equal(offer('p2').verb, 'prompt.elevator.ride', 'the elevator comes before setting down');
  go('p2', 10, 10);
  assert.equal(offer('p2').verb, 'prompt.fuel.setDown');
  pressE('p2');
  assert.equal(objective.field.barrelOf('p2'), null);
});
