import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { EncounterZones } from '../web/js/game/EncounterZones.js';
import { WaveDirector } from '../web/js/game/WaveDirector.js';
import { RouteGuide, FacingGuide } from '../web/js/game/horde/ForwardGuide.js';
import { AmbushGroup, AMBUSH_STATES } from '../web/js/game/horde/AmbushGroup.js';
import { GuardPost } from '../web/js/enemies/GuardPost.js';

// A straight road 100 m long: z = 0 to z = -100, so progress is -z / 100.
const guide = () => new RouteGuide([[0, 0], [0, -100]]);
const SETTINGS = () => ({
  clearedAlive: 2,
  trickle: { maxAlive: 2, interval: 6 },
  list: [{ id: 'first', to: 0.5, groups: ['a', 'b'] }, { id: 'second', to: 1, groups: ['c'] }],
});

function groupSet() {
  const groups = ['a', 'b', 'c'].map(id => new AmbushGroup({ id, x: 0, z: 0, radius: 1, count: 3, wakeDistance: 18 }));
  return Object.fromEntries(groups.map(group => [group.id, group]));
}

/** Puts a group through to done, leaving its post for the zombies that stand under it. */
function release(group, count = 3) {
  group.begin(count, 100);
  for (let i = 0; i < count; i++) group.place();
  assert.equal(group.state, AMBUSH_STATES.DONE);
}

const player = (z, extra = {}) => ({ id: 'p', controller: { x: 0, z }, damageable: { alive: true }, downed: false, ...extra });
const zombie = (group, alive = true) => ({ active: true, damageable: { alive }, guard: group.post });

function setup(groups = groupSet()) {
  const events = new EventBus();
  const seen = [];
  events.on(EVENTS.ZONE_CLEARED, detail => seen.push(detail));
  const zones = new EncounterZones(SETTINGS(), { guide: guide(), groups: () => Object.values(groups) });
  const ctx = { players: [player(-5)], enemies: [], events };
  zones.start(1, ctx);
  return { zones, groups, ctx, seen };
}

test('EncounterZones is a WaveDirector that never spawns and never ends the wave', () => {
  const { zones, ctx } = setup();
  assert.ok(zones instanceof WaveDirector);
  assert.equal(zones.nextSpawn(ctx, {}), false);
  assert.equal(zones.nextReclaim(ctx), null);
  assert.equal(zones.openEnded, true);
});

test('it needs a route guide and a groups function', () => {
  assert.throws(() => new EncounterZones(SETTINGS(), { guide: new FacingGuide(), groups: () => [] }), /RouteGuide/);
  assert.throws(() => new EncounterZones(SETTINGS(), { guide: guide() }), /groups/);
});

test('the current zone follows the furthest standing player and never goes back', () => {
  const { zones, ctx } = setup();
  zones.update(0.1, ctx);
  assert.equal(zones.current, 0);
  assert.equal(zones.zone.id, 'first');
  ctx.players[0].controller.z = -60;
  zones.update(0.1, ctx);
  assert.equal(zones.current, 1);
  ctx.players[0].controller.z = -10; // turning back does not undo it
  zones.update(0.1, ctx);
  assert.equal(zones.current, 1);
  assert.equal(zones.reached, 0.6);
});

test('a dead or downed player does not move the zone on; two players count the furthest', () => {
  const { zones, ctx } = setup();
  ctx.players.push(player(-80, { downed: true }), player(-90, { damageable: { alive: false } }));
  zones.update(0.1, ctx);
  assert.equal(zones.current, 0);
  ctx.players.push(player(-55));
  zones.update(0.1, ctx);
  assert.equal(zones.current, 1);
});

test('a zone is not cleared while one of its groups still waits or is placing', () => {
  const { zones, groups, ctx, seen } = setup();
  release(groups.a);
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], false, 'group b has not been released');
  groups.b.begin(3, 100);
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], false, 'group b is still putting out zombies');
  assert.deepEqual(seen, []);
});

test('a zone is cleared once its groups are out and at most clearedAlive zombies of them stand', () => {
  const { zones, groups, ctx, seen } = setup();
  release(groups.a);
  release(groups.b);
  ctx.enemies.push(zombie(groups.a), zombie(groups.a), zombie(groups.b));
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], false, 'three still alive');
  ctx.enemies.pop();
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], true, 'two alive is the threshold');
  assert.deepEqual(seen, [{ zoneId: 'first', index: 0 }]);
});

test('zombies that are dead, inactive or under another zone\'s post do not count', () => {
  const { zones, groups, ctx } = setup();
  release(groups.a);
  release(groups.b);
  release(groups.c);
  for (let i = 0; i < 5; i++) ctx.enemies.push(zombie(groups.c));
  ctx.enemies.push(zombie(groups.a, false), { ...zombie(groups.a), active: false }, { active: true, damageable: { alive: true }, guard: null });
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], true);
  assert.equal(zones.cleared[1], false, 'five of its own still stand');
});

test('clearing is announced once and stays cleared when zombies come back', () => {
  const { zones, groups, ctx, seen } = setup();
  release(groups.a);
  release(groups.b);
  zones.update(0.1, ctx);
  zones.update(0.1, ctx);
  assert.equal(seen.length, 1);
  for (let i = 0; i < 5; i++) ctx.enemies.push(zombie(groups.a));
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], true);
  assert.equal(seen.length, 1);
});

test('the trickle is null until the players stand in a cleared zone', () => {
  const { zones, groups, ctx } = setup();
  assert.equal(zones.trickle, null);
  release(groups.a);
  release(groups.b);
  zones.update(0.1, ctx);
  assert.equal(zones.inClearedZone, true);
  assert.deepEqual({ ...zones.trickle }, { maxAlive: 2, interval: 6, batch: 1, quietSeconds: 0, perExtraPlayer: { batch: 0, maxAlive: 0 } });
  ctx.players[0].controller.z = -60; // into the next zone, whose group has not been put out
  zones.update(0.1, ctx);
  assert.equal(zones.inClearedZone, false);
  assert.equal(zones.trickle, null);
});

test('a group dropped without placing anything still counts as out', () => {
  const { zones, groups, ctx } = setup();
  groups.a.begin(3, 100);
  groups.a.finish();
  release(groups.b);
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], true);
});

test('a zone naming a group that is not in the run is never cleared', () => {
  const groups = groupSet();
  delete groups.b;
  const { zones, ctx } = setup(groups);
  release(groups.a);
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], false);
});

test('start() forgets everything for a new run', () => {
  const { zones, groups, ctx } = setup();
  release(groups.a);
  release(groups.b);
  ctx.players[0].controller.z = -70;
  zones.update(0.1, ctx);
  assert.equal(zones.cleared[0], true);
  zones.start(1, ctx);
  assert.deepEqual([zones.reached, zones.cleared[0]], [0, false]);
});

test('update refuses a bad step', () => {
  const { zones, ctx } = setup();
  assert.throws(() => zones.update(-1, ctx), RangeError);
  assert.throws(() => zones.update(NaN, ctx), RangeError);
});

test('GuardPost is what tells a zone\'s zombies apart', () => {
  const group = new AmbushGroup({ id: 'a', x: 0, z: 0, radius: 1, count: 1, wakeDistance: 18 });
  group.begin(1, 10);
  assert.ok(group.post instanceof GuardPost);
});

test('the trickle stays quiet for quietSeconds after a zone is cleared, counted in update time', () => {
  const groups = groupSet();
  const events = new EventBus();
  const settings = { ...SETTINGS(), trickle: { maxAlive: 8, interval: 6, batch: 4, quietSeconds: 18 } };
  const zones = new EncounterZones(settings, { guide: guide(), groups: () => Object.values(groups) });
  const ctx = { players: [player(-5)], enemies: [], events };
  zones.start(1, ctx);
  zones.update(10, ctx); // 10 s pass before anything is cleared
  assert.equal(zones.trickle, null);
  release(groups.a);
  release(groups.b);
  zones.update(0, ctx);
  assert.equal(zones.clearedAt[0], 10, 'noted in simulated time');
  assert.equal(zones.trickle.maxAliveFor(3), 0, 'quiet: nothing may be alive');
  assert.equal(zones.trickle.batchFor(3), 0, 'and no batch comes');
  zones.update(17.9, ctx);
  assert.equal(zones.trickle.maxAliveFor(1), 0, 'still quiet 17.9 s after the clear');
  zones.update(0.1, ctx);
  assert.equal(zones.trickle, zones.settings.trickle, 'the real trickle at 18 s');
  assert.equal(zones.trickle.maxAliveFor(1), 8);
  assert.equal(zones.trickle.batchFor(1), 4);
});

test('a new run starts the clock and the zones over', () => {
  const groups = groupSet();
  const settings = { ...SETTINGS(), trickle: { maxAlive: 8, interval: 6, quietSeconds: 5 } };
  const zones = new EncounterZones(settings, { guide: guide(), groups: () => Object.values(groups) });
  const ctx = { players: [player(-5)], enemies: [], events: new EventBus() };
  zones.start(1, ctx);
  release(groups.a);
  release(groups.b);
  zones.update(3, ctx);
  zones.start(1, ctx);
  assert.equal(zones.elapsed, 0);
  assert.deepEqual(zones.clearedAt, [null, null]);
});
