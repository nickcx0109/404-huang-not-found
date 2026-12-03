import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { RouteGuide } from '../web/js/game/horde/ForwardGuide.js';
import { HordeRamp, RouteHordeRamp, createRamp } from '../web/js/game/horde/HordeRamp.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b);

/** A 100 m straight road toward -Z: progress is simply -z / 100. */
const ROUTE = [[0, 0], [0, -100]];
const RAMP = Object.freeze({ points: [
  { at: 0, strength: 0.3, types: { runner: 0.2 } },
  { at: 0.2, strength: 0.3, types: { runner: 0.2 } },
  { at: 0.6, strength: 1 },
] });
const HORDE = Object.freeze({
  maxAlive: 26, maxAwake: 40, perExtraPlayer: 4, spawnInterval: 0.8, minDistance: 18, maxDistance: 35, reclaimDistance: 60,
  fogDistance: 28, viewHalfAngle: 55, maxPathRatio: 2.2, lookAhead: 25,
  directions: { front: 0.45, sides: 0.35, back: 0.20 }, arcs: { front: 90, back: 90 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 }, route: ROUTE,
});

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function player(id, x, z) {
  return { id, controller: { x, y: 0, z, yaw: 0 }, damageable: { alive: true }, downed: false };
}

function field(players, rng = seeded(7)) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -150, maxX: 150, minZ: -150, maxZ: 150 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: [] }, markers: [] }, rng });
  ctx.players.push(...players);
  return ctx;
}

function enemyAt(x, z) {
  return { active: true, damageable: { alive: true }, position: { x, y: 0, z } };
}

function ramp(points = RAMP.points) {
  return new RouteHordeRamp(new HordeSettings({ ...HORDE, ramp: { points } }).ramp, new RouteGuide(ROUTE));
}

test('the plain HordeRamp is full strength and passes every number through', () => {
  const flat = new HordeRamp();
  flat.survey([player('p1', 0, -90)]);
  assert.equal(flat.strength, 1);
  assert.equal(flat.count(26), 26);
  assert.equal(flat.interval(0.8), 0.8);
  assert.equal(flat.weight('runner', 33), 33);
  assert.ok(createRamp(new HordeSettings(HORDE), new RouteGuide(ROUTE)) instanceof HordeRamp);
  assert.ok(!(createRamp(new HordeSettings(HORDE), new RouteGuide(ROUTE)) instanceof RouteHordeRamp), 'no ramp block, no ramp');
  assert.ok(createRamp(new HordeSettings({ ...HORDE, ramp: RAMP }), new RouteGuide(ROUTE)) instanceof RouteHordeRamp);
});

test('a route ramp starts thin, blends between its points and reaches full strength', () => {
  const r = ramp();
  r.survey([player('p1', 0, 0)]);
  near(r.strength, 0.3);
  assert.equal(r.count(26), 8);
  near(r.interval(0.8), 0.8 / 0.3);
  near(r.weight('runner', 33), 33 * 0.2);
  assert.equal(r.weight('walker', 55), 55, 'a kind left out keeps its weight');
  r.survey([player('p1', 0, -15)]);
  near(r.strength, 0.3, 1e-9);
  r.survey([player('p1', 3, -40)]);
  near(r.reached, 0.4);
  near(r.strength, 0.65);
  near(r.weight('runner', 1), 0.6);
  r.survey([player('p1', 0, -80)]);
  assert.equal(r.strength, 1);
  assert.equal(r.count(26), 26);
  assert.equal(r.interval(0.8), 0.8);
});

test('progress is the furthest player and never goes back', () => {
  const r = ramp();
  r.survey([player('p1', 0, -5), player('p2', 0, -40)]);
  near(r.reached, 0.4);
  r.survey([player('p1', 0, -5), player('p2', 0, -10)]);
  near(r.reached, 0.4, 1e-9);
  near(r.strength, 0.65);
  r.survey([]);
  near(r.reached, 0.4, 1e-9);
});

test('even the thinnest horde keeps one zombie coming', () => {
  const r = ramp([{ at: 0, strength: 0.01 }]);
  assert.equal(r.count(26), 1);
  assert.equal(r.count(1), 1);
  assert.throws(() => new RouteHordeRamp(RAMP.points, null), TypeError);
});

test('HordeSettings reads a ramp and rejects nonsense with the field path', () => {
  const settings = new HordeSettings({ ...HORDE, ramp: RAMP });
  assert.equal(settings.ramp.length, 3);
  assert.equal(settings.ramp[2].types.runner, 1);
  assert.equal(new HordeSettings(HORDE).ramp, null);
  assert.throws(() => settings.ramp[0].strength = 1, TypeError, 'frozen');
  const bad = points => () => new HordeSettings({ ...HORDE, ramp: { points } });
  assert.throws(() => new HordeSettings({ ...HORDE, route: undefined, ramp: RAMP }), /horde\.ramp needs horde\.route/);
  assert.throws(() => new HordeSettings({ ...HORDE, ramp: [] }), /horde\.ramp must be an object/);
  assert.throws(bad([]), /horde\.ramp\.points/);
  assert.throws(bad([{ at: 0.5, strength: 0.5 }, { at: 0.5, strength: 1 }]), /points\[1\]\.at/);
  assert.throws(bad([{ at: 1.5, strength: 0.5 }]), /points\[0\]\.at/);
  assert.throws(bad([{ at: 0, strength: 0 }]), /points\[0\]\.strength/);
  assert.throws(bad([{ at: 0, strength: 1.5 }]), /points\[0\]\.strength/);
  assert.throws(bad([{ at: 0, strength: 1, types: { ghost: 1 } }]), /types\.ghost/);
  assert.throws(bad([{ at: 0, strength: 1, types: { runner: -1 } }]), /types/);
  assert.throws(bad([{ at: 0, strength: 1, types: { walker: 0, runner: 0, tank: 0, exploder: 0 } }]), /no kind/);
});
