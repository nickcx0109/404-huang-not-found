import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { AmbientHordeDirector } from '../web/js/game/AmbientHordeDirector.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { CameraSight } from '../web/js/game/horde/HordeSight.js';
import { WoodsEdgePlacement } from '../web/js/game/horde/SpawnPlacement.js';

const SIGHT = { verticalHalfAngle: 45, eyeHeight: 1.7, heights: [0.2, 0.9, 1.75], halfWidth: 0.35, cover: ['tree'], trunkScale: 0.8 };
const ROUTE = [[0, 50], [0, -400]];
const HORDE = Object.freeze({
  maxAlive: 26, perExtraPlayer: 4, spawnInterval: 0.8, minDistance: 18, maxDistance: 50, reclaimDistance: 60,
  fogDistance: 38, viewHalfAngle: 70, maxPathRatio: 2.2, lookAhead: 25,
  directions: { front: 0.6, sides: 0.4, back: 0 }, arcs: { front: 90, back: 180 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
  route: ROUTE, sight: SIGHT, woods: { inner: 6.6, outer: 8.1 },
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

function player(id, x, z, yaw = 0, { downed = false } = {}) {
  return { id, controller: { x, y: 0, z, yaw, pitch: 0 }, damageable: { alive: true }, downed };
}

/** A straight road 17.5 m wide (invisible walls at ±8.75) running to -Z, as in chapter 1. */
function road(players, rng = seeded(5)) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -30, maxX: 30, minZ: -400, maxZ: 50 };
  const wall = (x) => ({ id: 'edge', x, y: 0, z: -175, w: 0.5, d: 450, h: 3, visible: false });
  for (const x of [-8.75, 8.75]) collision.add(CollisionWorld.fromLevel({ colliders: [wall(x)], bounds: { x: 0, z: 0, w: 1, d: 1 } }).boxes[0]);
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: [] }, markers: [], props: [] }, rng });
  ctx.players.push(...players);
  return ctx;
}

function spawnMany(director, ctx, count, onSpawn) {
  const result = {};
  for (let spawned = 0, guard = 0; spawned < count && guard < count * 80; guard++) {
    director.update(5, ctx);
    if (!director.nextSpawn(ctx, result)) continue;
    spawned++;
    onSpawn({ ...result });
  }
}

/**
 * An independent check of what a 16:9 / 21:9 camera (vertical FOV 70) would show, using the renderer's own rules:
 * inside the frustum, closer in depth than the far plane (37 m for chapter 1's fog), open line. No cover at all.
 */
function cameraShows(controller, x, z, { aspect = 21 / 9, far = 37 } = {}) {
  const tanV = Math.tan(35 * Math.PI / 180);
  const tanH = tanV * aspect;
  const fx = -Math.sin(controller.yaw), fz = -Math.cos(controller.yaw);
  for (const h of [0.2, 0.9, 1.75]) {
    for (const side of [-0.35, 0, 0.35]) {
      const dx = x - controller.x, dz = z - controller.z, flat = Math.hypot(dx, dz);
      const px = dx + (-dz / flat) * side, pz = dz + (dx / flat) * side, py = h - 1.7;
      const depth = px * fx + pz * fz;
      if (depth <= 0.1 || depth >= far) continue;
      const across = px * Math.cos(controller.yaw) - pz * Math.sin(controller.yaw);
      if (Math.abs(across) <= depth * tanH && Math.abs(py) <= depth * tanV) return true;
    }
  }
  return false;
}

test('HordeSettings reads the sight and woods blocks and names the field that is wrong', () => {
  const settings = new HordeSettings(HORDE);
  assert.deepEqual(settings.sight.heights, [0.2, 0.9, 1.75]);
  assert.equal(settings.woods.outer, 8.1);
  const plain = new HordeSettings({ ...HORDE, sight: undefined, woods: undefined });
  assert.equal(plain.sight, null);
  assert.equal(plain.woods, null);
  assert.throws(() => new HordeSettings({ ...HORDE, sight: { ...SIGHT, heights: [] } }), /horde\.sight\.heights/);
  assert.throws(() => new HordeSettings({ ...HORDE, sight: { ...SIGHT, verticalHalfAngle: 90 } }), /horde\.sight\.verticalHalfAngle/);
  assert.throws(() => new HordeSettings({ ...HORDE, sight: { ...SIGHT, cover: [''] } }), /horde\.sight\.cover/);
  assert.equal(settings.sight.boxCover, true, 'boxes hide unless a level says not');
  assert.equal(new HordeSettings({ ...HORDE, sight: { ...SIGHT, boxCover: false } }).sight.boxCover, false);
  assert.throws(() => new HordeSettings({ ...HORDE, sight: { ...SIGHT, boxCover: 'no' } }), /horde\.sight\.boxCover/);
  assert.throws(() => new HordeSettings({ ...HORDE, woods: { inner: 8, outer: 7 } }), /horde\.woods\.outer/);
  assert.throws(() => new HordeSettings({ ...HORDE, route: undefined, woods: { inner: 6, outer: 7 } }), /horde\.woods needs horde\.route/);
});

test('with sight and woods, every spawn is at the edge of the woods, ahead or beside, and out of any camera\'s view', () => {
  const ctx = road([player('p1', 0, 0, 0)]);
  const director = new AmbientHordeDirector(HORDE);
  assert.ok(director.sight instanceof CameraSight);
  assert.ok(director.placement instanceof WoodsEdgePlacement);
  director.start(1, ctx);
  const spawns = [];
  spawnMany(director, ctx, 300, spawn => spawns.push(spawn));
  assert.equal(spawns.length, 300);
  for (const spawn of spawns) {
    assert.ok(Math.abs(spawn.x) >= 6.6 - 1e-9 && Math.abs(spawn.x) <= 8.1 + 1e-9, `x ${spawn.x}`);
    assert.ok(spawn.z <= 1e-9, `behind the player at z ${spawn.z}`);
    assert.equal(cameraShows(ctx.players[0].controller, spawn.x, spawn.z), false, `in view at ${spawn.x}, ${spawn.z}`);
  }
});

test('a player looking into the trees on one side lets zombies step out of the trees out of their view, closer than the fog', () => {
  const ctx = road([player('p1', 0, 0, Math.PI / 2)]); // looking at the trees on the -X side
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const near = [];
  spawnMany(director, ctx, 200, spawn => {
    assert.equal(cameraShows(ctx.players[0].controller, spawn.x, spawn.z), false, `in view at ${spawn.x}, ${spawn.z}`);
    assert.ok(spawn.z <= 1e-9, 'never behind on the road');
    if (Math.hypot(spawn.x, spawn.z) < 37) near.push(spawn);
  });
  assert.ok(near.length > 20, 'near ones: ' + near.length);
});

test('a player who is down still sees: nothing appears in front of them', () => {
  const ctx = road([player('p1', 0, 0, 0), player('p2', 0, -30, Math.PI, { downed: true })]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  spawnMany(director, ctx, 150, spawn => {
    for (const watcher of ctx.players) {
      assert.equal(cameraShows(watcher.controller, spawn.x, spawn.z), false, `${watcher.id} sees ${spawn.x}, ${spawn.z}`);
    }
  });
});
