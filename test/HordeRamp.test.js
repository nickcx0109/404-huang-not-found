import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { AmbientHordeDirector } from '../web/js/game/AmbientHordeDirector.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { RouteGuide } from '../web/js/game/horde/ForwardGuide.js';
import { HordeRamp, RouteHordeRamp, createRamp } from '../web/js/game/horde/HordeRamp.js';
import { createSession } from '../web/js/game/createSession.js';
import { SessionRoomGame } from '../server/game/SessionRoomGame.js';
import { ambientChapterOne } from './support/ch1AmbientHorde.js';

const ch1 = ambientChapterOne(); // the pre-G54 ambient horde (the ramp is the same in the shipped chapter 1)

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
  assert.equal(flat.batch(), 1, 'one zombie per spawn unless a ramp asks for a batch');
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

test('at the start of the road the director keeps fewer alive and spawns more slowly', () => {
  const ctx = field([player('p1', 0, 0)]);
  const director = new AmbientHordeDirector({ ...HORDE, ramp: RAMP });
  director.start(1, ctx);
  const result = {};
  ctx.enemies = Array.from({ length: 8 }, () => enemyAt(0, 20));
  director.update(60, ctx);
  assert.equal(director.nextSpawn(ctx, result), false, '8 of 26 alive is full at 30%');
  ctx.enemies.pop();
  assert.equal(director.nextSpawn(ctx, result), true);
  ctx.enemies.length = 0;
  director.update(0.8 / 0.3 - 0.05, ctx);
  assert.equal(director.nextSpawn(ctx, result), false, 'the wait is stretched');
  director.update(0.1, ctx);
  assert.equal(director.nextSpawn(ctx, result), true);

  ctx.players[0].controller.z = -70; // past 60% of the road
  ctx.enemies = Array.from({ length: 25 }, () => enemyAt(0, -50));
  director.update(60, ctx);
  assert.equal(director.nextSpawn(ctx, result), true, 'full strength: 26 may be alive');
  director.update(0.81, ctx);
  ctx.enemies.push(enemyAt(0, -50));
  assert.equal(director.nextSpawn(ctx, result), false);
});

test('few runners early on, the level mix once the road is two thirds done', () => {
  const count = (z, total = 2000) => {
    const ctx = field([player('p1', 0, z)], seeded(5));
    const director = new AmbientHordeDirector({ ...HORDE, ramp: RAMP });
    director.start(1, ctx);
    const counts = { walker: 0, runner: 0, tank: 0, exploder: 0 };
    const result = {};
    for (let spawned = 0, guard = 0; spawned < total && guard < total * 50; guard++) {
      director.update(10, ctx);
      if (director.nextSpawn(ctx, result)) {
        spawned++;
        counts[result.type]++;
      }
    }
    return counts.runner / total;
  };
  const early = count(0);
  const late = count(-80);
  assert.ok(Math.abs(early - 6.6 / 73.6) < 0.03, 'about 9% runners at the start: ' + early);
  assert.ok(Math.abs(late - 0.33) < 0.04, 'the level mix later: ' + late);
});

test('the road ahead is topped up to a thinner front early on', () => {
  const FRONT = { target: 12, minDistance: 15, maxDistance: 35, halfAngle: 45, interval: 1.5 };
  const setup = (z, inFront, behind) => {
    const ctx = field([player('p1', 0, z)]);
    const director = new AmbientHordeDirector({ ...HORDE, front: FRONT, ramp: RAMP });
    director.start(1, ctx);
    ctx.enemies = [
      ...Array.from({ length: inFront }, () => enemyAt(0, z - 25)),
      ...Array.from({ length: behind }, () => enemyAt(0, z + 20)),
    ];
    return { ctx, director };
  };
  // 30% of 12 is 4 in front; 30% of maxAlive 26 is 8, of maxAwake 40 is 12.
  let { ctx, director } = setup(0, 3, 6);
  assert.equal(director.nextSpawn(ctx, {}), true, 'three in front is thin: topped up above maxAlive');
  director.update(1.5, ctx);
  assert.equal(director.nextSpawn(ctx, {}), false, 'and the top-up waits are stretched too');
  ({ ctx, director } = setup(0, 4, 6));
  assert.equal(director.nextSpawn(ctx, {}), false, 'four in front is enough early on');
  ({ ctx, director } = setup(0, 3, 9));
  assert.equal(director.nextSpawn(ctx, {}), false, 'the awake cap is thinner too');
  ({ ctx, director } = setup(-70, 4, 6));
  assert.equal(director.nextSpawn(ctx, {}), true, 'at full strength four in front is not enough');
});

test('a ramp at full strength all the way spawns exactly as no ramp at all', () => {
  const spawns = data => {
    const ctx = field([player('p1', 0, 0)], seeded(9));
    const director = new AmbientHordeDirector(data);
    director.start(1, ctx);
    const out = [];
    const result = {};
    for (let tick = 0; tick < 200; tick++) {
      director.update(0.3, ctx);
      if (director.nextSpawn(ctx, result)) {
        out.push(`${result.type} ${result.x.toFixed(6)} ${result.z.toFixed(6)}`);
        ctx.enemies.push(enemyAt(result.x, result.z));
      }
      if (tick === 100) ctx.players[0].controller.z = -60;
    }
    return out;
  };
  const plain = spawns(HORDE);
  assert.ok(plain.length > 20);
  assert.deepEqual(spawns({ ...HORDE, ramp: { points: [{ at: 0, strength: 1 }] } }), plain);
});

test('chapter 1 starts at about a third of its horde with few runners and is at full strength by 60% of the road', () => {
  const settings = new HordeSettings(ch1.horde);
  const r = new RouteHordeRamp(settings.ramp, new RouteGuide(settings.route));
  const [startX, startZ] = settings.route[0];
  r.survey([player('p1', startX, startZ)]);
  assert.ok(r.strength >= 0.3 && r.strength <= 0.4, 'strength ' + r.strength);
  assert.ok(r.count(settings.maxAlive) <= 10 && r.count(settings.front.target) <= 5);
  const runners = settings.types.runner * r.weight('runner', 1);
  assert.ok(runners / (settings.types.walker + runners + settings.types.tank + settings.types.exploder) < 0.15, 'few runners');
  r.survey([player('p1', 90, -194)]);
  assert.equal(r.strength, 1);
  assert.equal(r.count(settings.maxAlive), settings.maxAlive);
});

test('the ramp runs the same in single player and on the server: both build it through createSession', t => {
  const players = [{ id: 'p1', controller: { x: 0, y: 0, z: 8, yaw: 0 } }];
  const single = createSession(ch1, { players, rng: seeded(5) });
  t.after(() => single.dispose());
  assert.ok(single.director.ramp instanceof RouteHordeRamp);
  single.start();
  for (let step = 0; step < 10; step++) single.update(1 / 30);
  assert.ok(single.director.ramp.strength < 0.4);
  players[0].controller.x = 90;
  players[0].controller.z = -150;
  for (let step = 0; step < 6 * 30; step++) single.update(1 / 30); // the ramp is asked again at the next spawn (waits are up to 4.3 s early on)
  assert.equal(single.director.ramp.strength, 1);

  const game = new SessionRoomGame({ loadLevel: () => ch1, now: () => 0, sessionOptions: { rng: seeded(5) } });
  t.after(() => game.end());
  assert.equal(game.start({ level: 'ch1', players: [{ id: 'p1', name: 'A' }], broadcast() {}, sendTo() {} }), true);
  assert.ok(game.session.director.ramp instanceof RouteHordeRamp, 'the server session has the ramp too');
  const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
  const waves = createSession(ch2, { players: [{ id: 'p1', controller: { x: 0, z: 8 } }] });
  t.after(() => waves.dispose());
  assert.equal(waves.director.ramp, undefined, 'the wave levels have no ramp at all');
});
