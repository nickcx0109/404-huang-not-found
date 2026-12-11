import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { Objective } from '../web/js/game/objectives/Objective.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { HitscanFire } from '../web/js/weapons/HitscanFire.js';
import { FuelObjective } from '../web/js/game/objectives/FuelObjective.js';
import { FuelProgress } from '../web/js/game/fuel/FuelProgress.js';
import { FUEL_RULES } from '../web/js/game/fuel/FuelRules.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';

const STEP = 1 / 30;
const floor = (extra = {}) => ({
  name: 'fuel-test',
  bounds: { w: 60, d: 60 },
  colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }, { x: 2, z: 0 }], zombies: [{ x: 25, z: 25, r: 0 }] },
  objective: { type: 'fuel', required: 2, total: 3, depot: 'lift' },
  markers: [
    { id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 },
    { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
    { id: 'fuel_03', type: 'fuel', x: 15, z: 0, r: 0.8 },
    { id: 'lift', type: 'objective', x: 0, z: -10, r: 1.6 },
  ],
  ...extra,
});

function run(level = floor(), ids = ['p1']) {
  const controllers = new Map(ids.map((id, index) => [id, { x: index * 2, z: 0, yaw: 0 }]));
  const session = createSession(level, { players: ids.map(id => ({ id, controller: controllers.get(id) })) });
  session.start();
  session.update(STEP);
  const go = (id, x, z) => { Object.assign(controllers.get(id), { x, z }); session.update(STEP); };
  const pressE = id => session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  return { session, controllers, go, pressE, objective: session.objective, field: session.objective.field };
}

test('Objectives builds a FuelObjective from a level and hands it the markers', () => {
  const level = floor();
  const objective = Objectives.standard().create(level.objective, level);
  assert.ok(objective instanceof FuelObjective && objective instanceof Objective);
  assert.equal(objective.field.barrels.length, 3);
  assert.equal(objective.field.depot.id, 'lift');
  assert.equal(new FuelObjective().field.required, FUEL_RULES.required, 'the story numbers by default');
});

test('E lifts a barrel, the carrier is slower, and the lift counts it', t => {
  const { session, controllers, go, pressE, objective, field } = run();
  t.after(() => session.dispose());
  assert.deepEqual(objective.tally, { label: 'tally.fuel', count: 0, target: 2 });
  assert.equal(objective.statusLine, 'status.fuel.collect');
  go('p1', 4.5, 0);
  assert.equal(session.pickups.offerFor(session.playerById('p1'), {}).verb, 'prompt.fuel.lift');
  pressE('p1');
  assert.equal(field.barrelOf('p1').id, 'fuel_01');
  session.update(STEP);
  session.update(STEP);
  assert.equal(controllers.get('p1').speedMultiplier, FUEL_RULES.carrySpeed);
  go('p1', 0, -9);
  pressE('p1');
  assert.equal(objective.tally.count, 1);
  for (let i = 0; i < 10; i++) session.update(STEP);
  assert.equal(controllers.get('p1').speedMultiplier, 1);
});

test('the objective and PlayerStatus say who has a barrel on their back until it is loaded or blows up', t => {
  const { session, go, pressE, objective } = run(floor(), ['p1', 'p2']);
  t.after(() => session.dispose());
  const status = new PlayerStatus();
  assert.equal(objective.carriedBy('p1'), null);
  assert.equal(status.read(session, 'p1').carrying, null);
  go('p1', 4.5, 0);
  pressE('p1');
  assert.equal(objective.carriedBy('p1'), 'carry.fuel');
  assert.equal(objective.carriedBy('p2'), null, 'only the carrier');
  assert.equal(status.read(session, 'p1').carrying, 'carry.fuel');
  assert.equal(status.read(session, 'p2').carrying, null);
  go('p1', 0, -9);
  pressE('p1');
  assert.equal(status.read(session, 'p1').carrying, null, 'gone once it is in the lift');
  go('p1', 9.5, 0);
  pressE('p1');
  assert.equal(status.read(session, 'p1').carrying, 'carry.fuel');
  session.context.aim = { origin: { x: 9.5, y: 1.0, z: -4 }, direction: { x: 0, y: 0, z: 1 } };
  new HitscanFire().fire({ damage: 1, range: 20 }, session.context, 'p2');
  assert.equal(status.read(session, 'p1').carrying, null, 'gone once it blew up');
  assert.equal(new FuelObjective({ carry: 'carry.other' }).carriedBy('nobody'), null);
});

test('objectives without things to carry report nothing carried', () => {
  class Plain extends Objective {}
  assert.equal(new Plain().carriedBy('p1'), null);
});

test('a full lift changes the line and does not end the level', t => {
  const { session, go, pressE, objective } = run();
  t.after(() => session.dispose());
  for (const x of [4.5, 9.5]) {
    go('p1', x, 0);
    pressE('p1');
    go('p1', 0, -9);
    pressE('p1');
  }
  session.update(STEP);
  assert.equal(objective.complete, true);
  assert.equal(objective.statusLine, 'status.fuel.done');
  assert.deepEqual(objective.tally, { label: 'tally.fuel', count: 2, target: 2 });
  assert.equal(session.state, 'playing', 'the chapter goes on: key card, lift to the roof');
  assert.equal(FuelProgress.fromJSON(objective.carryState()).complete, true, 'later steps can read it');
});

test('a zombie hit on the carrier does not set the barrel off', t => {
  const { session, go, pressE, field } = run();
  t.after(() => session.dispose());
  go('p1', 4.5, 0);
  pressE('p1');
  const player = session.playerById('p1');
  player.damageable.takeDamage(new DamageInfo({ amount: 6, sourceId: 'enemy-1', targetId: 'p1', kind: 'melee' }));
  assert.equal(field.barrelOf('p1').id, 'fuel_01');
  assert.equal(player.damageable.health, 100 - 6);
  assert.equal(field.usable, 3);
});

test('a bullet blows up a barrel on the ground or on a back and hurts those near it', t => {
  const { session, go, pressE, objective, field } = run(floor(), ['p1', 'p2']);
  t.after(() => session.dispose());
  const ctx = session.context;
  const gun = new HitscanFire();
  go('p1', 4.5, 0);
  pressE('p1');
  const player = session.playerById('p1');
  // From p1's own spot at the barrel on its own back: p1 stands at 4.5, the barrel on the ground is fuel_02 at x 10.
  ctx.aim = { origin: { x: 10, y: 0.5, z: -4 }, direction: { x: 0, y: 0, z: 1 } };
  const hit = gun.fire({ damage: 1, range: 20 }, ctx, 'p1');
  assert.deepEqual([hit.targetId, hit.hitPart, Math.round(hit.distance * 100)], ['fuel_02', 'object', 365]);
  assert.equal(field.barrels[1].state, 'destroyed');
  assert.equal(field.usable, 2);
  // The carrier's own shot passes its own barrel; a teammate's shot sets it off.
  ctx.aim = { origin: { x: 4.5, y: 1.0, z: -4 }, direction: { x: 0, y: 0, z: 1 } };
  assert.equal(gun.fire({ damage: 1, range: 20 }, ctx, 'p1'), null);
  assert.equal(field.barrelOf('p1').id, 'fuel_01');
  assert.equal(gun.fire({ damage: 1, range: 20 }, ctx, 'p2').targetId, 'fuel_01');
  assert.equal(field.barrelOf('p1'), null);
  assert.equal(player.damageable.health, 100 - FUEL_RULES.blastDamage / 2);
  assert.equal(field.usable, 1);
  assert.equal(objective.tally.count, 0);
});

test('too many barrels lost is game over, and nothing explodes after the session is disposed', () => {
  const { session, go, pressE, field } = run(floor(), ['p1', 'p2']);
  const player = session.playerById('p1');
  player.damageable.maxHealth = player.damageable.health = 1000;
  for (const x of [4.5, 9.5]) {
    go('p1', x, 0);
    pressE('p1');
    const ctx = session.context;
    ctx.aim = { origin: { x, y: 1.0, z: -4 }, direction: { x: 0, y: 0, z: 1 } };
    new HitscanFire().fire({ damage: 1, range: 20 }, ctx, 'p2');
  }
  assert.equal(field.failed, true);
  session.update(STEP);
  assert.equal(session.state, 'game-over');
  assert.equal(session.lose(), false, 'already over');
  const events = session.context.events;
  session.dispose();
  assert.equal(session.context.shotTargets.size, 1, 'only the teammate provider remains');
});

test('the run continues on another floor with the barrel still on the back', t => {
  const ground = run(floor(), ['p1', 'p2']);
  ground.go('p1', 4.5, 0);
  ground.pressE('p1');
  ground.go('p1', 0, -9);
  ground.pressE('p1');                       // fuel_01 in the lift
  ground.go('p2', 9.5, 0);
  ground.pressE('p2');                       // fuel_02 on p2's back
  const state = JSON.parse(JSON.stringify(ground.objective.carryState()));
  ground.session.dispose();

  const upstairs = run(floor({
    name: 'fuel-test-2f', objective: { type: 'fuel', required: 2, total: 3 },
    markers: [{ id: 'fuel_03', type: 'fuel', x: 15, z: 0, r: 0.8 }],
  }), ['p1', 'p2']);
  t.after(() => upstairs.session.dispose());
  upstairs.objective.restoreCarry(state, upstairs.session);
  assert.equal(upstairs.objective.tally.count, 1);
  assert.equal(upstairs.field.depot, null);
  assert.equal(upstairs.field.barrelOf('p2').id, 'fuel_02');
  upstairs.session.update(STEP);
  upstairs.session.update(STEP);
  assert.equal(upstairs.controllers.get('p2').speedMultiplier, FUEL_RULES.carrySpeed);
  upstairs.objective.restoreCarry({ type: 'hold', seconds: 3 }, upstairs.session);
  assert.equal(upstairs.objective.tally.count, 1, 'state of another kind is ignored');
});

test('the shipped chapter 3 floors ask for 10 of 20 barrels and load them on the ground floor', () => {
  const read = name => JSON.parse(readFileSync(new URL('../web/levels/' + name + '.json', import.meta.url), 'utf8'));
  const [ground, upper] = ['ch3', 'ch3_2f'].map(name => Objectives.standard().create(read(name).objective, read(name)));
  assert.ok(ground instanceof FuelObjective && upper instanceof FuelObjective);
  assert.equal(ground.field.barrels.length + upper.field.barrels.length, ground.field.rules.total);
  assert.deepEqual([ground.field.required, upper.field.required, ground.field.rules.total], [10, 10, 20]);
  assert.equal(ground.field.depot.id, 'lift');
  assert.equal(upper.field.depot, null);
  const ids = [...ground.field.barrels, ...upper.field.barrels].map(barrel => barrel.id);
  assert.equal(new Set(ids).size, 20, 'barrel ids are unique across the floors');
});

test('E away from the lift sets the barrel down in front, anyone can lift it again, at the lift it still loads', t => {
  const { session, controllers, go, pressE, objective, field } = run(floor(), ['p1', 'p2']);
  t.after(() => session.dispose());
  go('p1', 4.5, 0);
  pressE('p1');
  assert.equal(field.barrelOf('p1').id, 'fuel_01');
  go('p1', 4.5, 8);
  assert.equal(session.pickups.offerFor(session.playerById('p1'), {}).verb, 'prompt.fuel.setDown');
  pressE('p1');
  assert.equal(field.barrelOf('p1'), null);
  assert.deepEqual([field.barrels[0].state, field.barrels[0].position.x, field.barrels[0].position.z], ['ground', 4.5, 7]);
  assert.equal(session.playerById('p1').weapons.handsLocked, false);
  go('p2', 4.5, 7.6);
  pressE('p2');
  assert.equal(field.barrelOf('p2').id, 'fuel_01', 'a teammate lifts it again');
  go('p2', 0, -9);
  assert.equal(session.pickups.offerFor(session.playerById('p2'), {}).verb, 'prompt.fuel.load');
  pressE('p2');
  assert.equal(objective.tally.count, 1, 'at the lift E loads it');
  assert.equal(controllers.get('p2').speedMultiplier, 1);
});
