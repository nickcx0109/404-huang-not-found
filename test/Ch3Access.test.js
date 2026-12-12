import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LevelData } from '../web/js/LevelData.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { LevelFlow } from '../web/js/level/LevelFlow.js';
import { CHAPTERS } from '../web/js/level/chapters.js';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { FuelKeycardObjective } from '../web/js/game/objectives/FuelKeycardObjective.js';
import { KeycardPickup } from '../web/js/game/access/KeycardPickup.js';

const read = name => JSON.parse(readFileSync(new URL('../web/levels/' + name + '.json', import.meta.url), 'utf8'));
const [ground, upper, roof] = ['ch3', 'ch3_2f', 'ch3_roof'].map(read);
const markersOf = (level, type) => level.markers.filter(marker => marker.type === type);
const CARD_STAND = { x: 12.4, z: -8.85 };
const LIFT_STAND = { x: -12.7, z: -47.3 };
const FULL_FUEL = { type: 'fuel', version: 1, delivered: Array.from({ length: 10 }, (_, i) => 'fuel_' + String(i + 1).padStart(2, '0')),
  destroyed: [], carried: {}, required: 10, total: 20 };

test('ch3 and ch3_2f are fuel_keycard floors; ch3_2f goes up to the roof, which is in the chapter', () => {
  assert.equal(ground.objective.type, 'fuel_keycard');
  assert.equal(upper.objective.type, 'fuel_keycard');
  assert.equal(upper.objective.to, 'ch3_roof');
  assert.ok(CHAPTERS.find(chapter => chapter.number === 3).levels.includes('ch3_roof'));
  assert.ok(Objectives.standard().create(upper.objective, upper) instanceof FuelKeycardObjective);
});

test('only ch3_2f has the key card and the elevator', () => {
  assert.deepEqual(markersOf(upper, 'keycard').map(marker => marker.id), ['keycard_east_office']);
  assert.deepEqual(markersOf(upper, 'elevator').map(marker => marker.id), ['elevator_core']);
  for (const level of [ground, roof]) {
    assert.equal(markersOf(level, 'keycard').length + markersOf(level, 'elevator').length, 0);
  }
});

test('the stairs to the roof are gone in both directions; the stairs up from the ground floor are one way (G127)', () => {
  const exits = level => markersOf(level, 'exit').map(marker => marker.id);
  assert.ok(!exits(upper).includes('to_ch3_roof'));
  assert.ok(!exits(roof).includes('to_ch3_2f'));
  assert.ok(exits(ground).includes('to_ch3_2f'));
  assert.deepEqual(exits(upper), [], 'nobody goes back down from the second floor');
  assert.deepEqual(markersOf(upper, 'arrival').map(marker => marker.id), ['from_ch3']);
});

test('the roof barricade stays as a plain wall that LevelFlow does not know', () => {
  assert.ok(upper.colliders.some(collider => collider.id === 'block_to_ch3_roof'));
  assert.ok(upper.props.some(prop => prop.name === 'ch3_barricade' && prop.collider === 'block_to_ch3_roof'));
  const data = new LevelData(upper, 'ch3_2f');
  const flow = new LevelFlow({
    level: data, collision: CollisionWorld.fromLevel(data), player: { x: 0, z: 0, spawnAt() {} }, navigate() {},
  });
  assert.deepEqual(flow.exits, []);
  assert.equal(flow.arrivalFrom('ch3').id, 'from_ch3');
  assert.equal(flow.isBlocked('to_ch3_roof'), false);
  assert.equal(flow.blocks.size, 0, 'no stair of this floor is blocked any more');
});

test('both stand points are free of colliders and inside the reach of the markers', () => {
  const data = new LevelData(upper, 'ch3_2f');
  const world = CollisionWorld.fromLevel(data);
  const player = (x, z) => ({ id: 'p1', position: { x, z }, body: { radius: 0.35 }, damageable: { alive: true }, downed: false });
  for (const at of [CARD_STAND, LIFT_STAND]) assert.equal(world.hit(at.x, at.z, 0.35, 0, 1.8), null, JSON.stringify(at));
  const objective = Objectives.standard().create(upper.objective, upper);
  assert.ok(objective.keycard instanceof KeycardPickup);
  assert.equal(objective.keycard.reaches(player(CARD_STAND.x, CARD_STAND.z)), true);
  assert.equal(objective.elevator.reaches(player(LIFT_STAND.x, LIFT_STAND.z)), true);
});

test('shipped 2F end to end: full fuel, the card, then the elevator asks for the roof', t => {
  const data = new LevelData(upper, 'ch3_2f');
  const controller = { x: 0, z: 0, yaw: 0 };
  const session = createSession(data, { players: [{ id: 'p1', controller }] });
  t.after(() => session.dispose());
  session.start();
  session.update(1 / 30);
  session.objective.restoreCarry(FULL_FUEL, session);
  const pressE = () => session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: 'p1' });
  const go = at => { Object.assign(controller, at); session.update(1 / 30); };
  assert.equal(session.objective.statusLine, 'status.keycard.find');
  assert.equal(session.objective.focus, 'keycard_east_office');
  go(LIFT_STAND);
  assert.equal(session.pickups.offerFor(session.playerById('p1'), {}).note, 'prompt.elevator.needKeycard');
  go(CARD_STAND);
  pressE();
  assert.equal(session.objective.statusLine, 'status.elevator.take');
  assert.equal(session.objective.focus, 'elevator_core');
  go(LIFT_STAND);
  pressE();
  assert.deepEqual(session.objective.takeDeparture(), { target: 'ch3_roof' });
});

test('shipped 1F: once the fuel is in, the stairs are the next step', t => {
  const data = new LevelData(ground, 'ch3');
  const session = createSession(data, { players: [{ id: 'p1', controller: { x: 0, z: 0, yaw: 0 } }] });
  t.after(() => session.dispose());
  session.start();
  session.update(1 / 30);
  assert.equal(session.objective.focus, null);
  assert.equal(session.objective.statusLine, 'status.fuel.collect');
  session.objective.restoreCarry(FULL_FUEL, session);
  assert.equal(session.objective.focus, 'to_ch3_2f');
  assert.equal(session.objective.statusLine, 'status.keycard.upstairs');
});

test('every focusProps entry names a marker and a prop of its level', () => {
  for (const [name, level] of [['ch3', ground], ['ch3_2f', upper], ['ch3_roof', roof]]) {
    const table = level.objective.focusProps;
    if (name !== 'ch3_roof') assert.ok(table && Object.keys(table).length > 0, name + ' has a focusProps table');
    for (const [markerId, entry] of Object.entries(table ?? {})) {
      assert.ok(level.markers.some(marker => marker.id === markerId), name + ': marker ' + markerId);
      assert.ok(level.props.some(prop => prop.name === entry.prop), name + ': prop ' + entry.prop);
    }
    assert.deepEqual(new LevelData(level, name).objective.focusProps, table, name + ': LevelData keeps the table');
  }
});

test('the key card is hidden: no beacon and no enlarged outline; the launch pad rim keeps full strength', () => {
  assert.deepEqual(Object.entries(upper.objective.focusProps).filter(([, e]) => e.beacon).map(([id]) => id), []);
  assert.deepEqual(upper.objective.focusProps.keycard_east_office, { prop: 'ch3_keycard' });
  assert.equal(roof.objective.focusProps.pad_deck.strength, undefined);
  assert.equal(ground.objective.focusProps.to_ch3_2f.beacon, undefined);
});
