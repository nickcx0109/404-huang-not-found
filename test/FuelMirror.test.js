import test from 'node:test';
import assert from 'node:assert/strict';
import { FuelMirror } from '../web/js/net/FuelMirror.js';
import { SnapshotWriter, CRATE_REFRESH_FRAMES } from '../server/game/SnapshotWriter.js';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { FuelObjective } from '../web/js/game/objectives/FuelObjective.js';
import { LiftMarker } from '../web/js/game/fuel/LiftMarker.js';
import { DepotHighlight } from '../web/js/game/fuel/DepotHighlight.js';

const LEVEL = {
  name: 'mirror-test', bounds: { w: 40, d: 40 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 15, z: 15, r: 0 }] },
  objective: { type: 'fuel', required: 1, total: 2, depot: 'lift' },
  markers: [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
  ],
};

test('FuelMirror starts with every barrel of the level on the ground', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.barrels.map(barrel => [barrel.id, barrel.state, barrel.home.x]), [['fuel_01', 'ground', 5], ['fuel_02', 'ground', 10]]);
  assert.equal(FuelMirror.fromLevel({}).barrels.length, 0);
});

test('FuelMirror follows the server list and reports what changed', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.apply(undefined), [], 'a snapshot without the list changes nothing');
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'carried', by: 'p2' }, { id: 'fuel_02', state: 'ground' }]), ['fuel_01']);
  assert.deepEqual([mirror.barrels[0].carried, mirror.barrels[0].carrierId], [true, 'p2']);
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'carried', by: 'p2' }]), [], 'the same again');
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'delivered' }, { id: 'fuel_02', state: 'flying' }, null]), ['fuel_01']);
  assert.deepEqual([mirror.barrels[0].spent, mirror.barrels[0].carrierId, mirror.barrels[1].state], [true, null, 'ground']);
});

test('FuelMirror takes in a barrel from another floor and lets it go again', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.deepEqual(mirror.apply([{ id: 'fuel_15', state: 'carried', by: 'p1' }]), ['fuel_15']);
  assert.deepEqual([mirror.barrels.length, mirror.barrels[2].visiting, mirror.barrels[2].carrierId], [3, true, 'p1']);
  assert.deepEqual(mirror.apply([{ id: 'fuel_01', state: 'ground' }]), ['fuel_15']);
  assert.equal(mirror.barrels.length, 2);
});

test('the snapshot lists the barrels when they change and now and then, and the mirror reads it', t => {
  const controller = { x: 4.5, z: 0, yaw: 0 };
  const session = createSession(LEVEL, { players: [{ id: 'p1', controller }] });
  t.after(() => session.dispose());
  session.start();
  session.update(1 / 30);
  session.update(1 / 30);
  const writer = new SnapshotWriter();
  const mirror = FuelMirror.fromLevel(LEVEL);
  const first = writer.frame(session, { tick: 1, time: 0 });
  assert.deepEqual(first.fuel, [{ id: 'fuel_01', state: 'ground' }, { id: 'fuel_02', state: 'ground' }]);
  assert.equal(writer.frame(session, { tick: 2, time: 0 }).fuel, undefined, 'nothing changed');
  session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: 'p1' });
  const lifted = writer.frame(session, { tick: 3, time: 0 });
  assert.deepEqual(lifted.fuel[0], { id: 'fuel_01', state: 'carried', by: 'p1' });
  assert.deepEqual(mirror.apply(lifted.fuel), ['fuel_01']);
  let resent = 0;
  for (let frame = 0; frame < CRATE_REFRESH_FRAMES; frame++) if (writer.frame(session, { tick: 4 + frame, time: 0 }).fuel) resent++;
  assert.equal(resent, 1, 'a page that missed it catches up within a second');
  const plain = createSession({ ...LEVEL, objective: undefined }, { players: [{ id: 'p1', controller }] });
  t.after(() => plain.dispose());
  assert.equal(new SnapshotWriter().frame(plain, { tick: 1, time: 0 }).fuel, undefined);
});

test('online the lift counts every barrel in it, also one from another floor loaded on an earlier visit (the tally)', () => {
  // A floor of two barrels; fuel_03 came down from upstairs on an earlier visit and is already in the lift, so it
  // is not in this floor's list any more. The server's field counts it; the list of barrels alone does not.
  const level = { ...LEVEL, objective: { type: 'fuel', required: 2, total: 3, depot: 'lift' } };
  const objective = new FuelObjective(level.objective, level);
  objective.restoreCarry({ type: 'fuel', version: 1, delivered: ['fuel_03', 'fuel_01'], destroyed: [], carried: {},
    required: 2, total: 3 }, { context: { players: [] } });
  assert.equal(objective.complete, true);
  const writer = new SnapshotWriter();
  const mirror = FuelMirror.fromLevel(level);
  mirror.applySnapshot({ fuel: writer.fuel({ objective }), tally: writer.tally({ objective }) });
  assert.equal(LiftMarker.readField(mirror, 'p1').delivered, 2);
  const sign = new LiftMarker({ spot: { x: 0, z: -10 }, required: 2 });
  assert.equal(sign.update({ x: 0, z: 0 }, LiftMarker.readField(mirror, 'p1')).visible, false, 'the lift sign goes');
  assert.equal(new DepotHighlight({ required: 2 }).update(mirror), false, 'and so does its outline');
  assert.deepEqual(mirror.applySnapshot({}), [], 'a snapshot without either changes nothing');
  assert.equal(mirror.delivered, 2);
});

test('before the server has sent a count the mirror counts the delivered barrels it lists', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  assert.equal(mirror.delivered, undefined);
  mirror.applySnapshot({ fuel: [{ id: 'fuel_01', state: 'delivered' }], tally: null });
  assert.equal(LiftMarker.readField(mirror, 'p1').delivered, 1);
});
