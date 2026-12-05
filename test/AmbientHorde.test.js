import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { AmbientHordeDirector, HORDE_RETRY_SECONDS } from '../web/js/game/AmbientHordeDirector.js';
import { LayeredDirector } from '../web/js/game/LayeredDirector.js';
import { AmbushDirector } from '../web/js/game/AmbushDirector.js';
import { TimedWaveDirector } from '../web/js/game/TimedWaveDirector.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { DirectionMix } from '../web/js/game/horde/DirectionMix.js';
import { RouteGuide, FacingGuide } from '../web/js/game/horde/ForwardGuide.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { createSession } from '../web/js/game/createSession.js';

const ch1 = JSON.parse(readFileSync(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));
const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const ch3 = JSON.parse(readFileSync(new URL('../web/levels/ch3.json', import.meta.url), 'utf8'));

const HORDE = Object.freeze({
  maxAlive: 26, perExtraPlayer: 4, spawnInterval: 0.8, minDistance: 18, maxDistance: 35, reclaimDistance: 60,
  fogDistance: 28, viewHalfAngle: 55, maxPathRatio: 2.2, lookAhead: 25,
  directions: { front: 0.45, sides: 0.35, back: 0.20 }, arcs: { front: 90, back: 90 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
});

/** A seeded generator, so the distribution checks do not depend on luck. */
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

function player(id, x, z, yaw = 0) {
  return { id, controller: { x, y: 0, z, yaw }, damageable: { alive: true }, downed: false };
}

/** An open field (or one with boxes) 300 m square, with the given players standing in it. */
function field(players, { boxes = [], rng = seeded(7) } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -150, maxX: 150, minZ: -150, maxZ: 150 };
  for (const box of boxes) collision.add(box);
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: [] }, markers: [] }, rng });
  ctx.players.push(...players);
  return ctx;
}

function enemyAt(x, z, alive = true) {
  return { active: true, damageable: { alive }, position: { x, y: 0, z } };
}

/** Asks for `count` spawns, advancing the clock past each wait. */
function spawnMany(director, ctx, count, onSpawn) {
  const result = {};
  for (let spawned = 0, guard = 0; spawned < count && guard < count * 50; guard++) {
    director.update(1, ctx);
    if (!director.nextSpawn(ctx, result)) continue;
    spawned++;
    onSpawn?.({ ...result });
  }
}

const bearingOf = (spawn, from, ahead) =>
  DirectionMix.wrap(Math.atan2(-(spawn.x - from.x), -(spawn.z - from.z)) - Math.atan2(-ahead.x, -ahead.z));

test('HordeSettings keeps the numbers of a level and rejects nonsense with the field path', () => {
  const settings = new HordeSettings(HORDE);
  assert.equal(settings.minDistance, 18);
  assert.equal(settings.route, null);
  assert.equal(settings.maxAliveFor(1), 26);
  assert.equal(settings.maxAliveFor(3), 34);
  assert.equal(new HordeSettings({ ...HORDE, perExtraPlayer: 20 }).maxAliveFor(3), 40, 'never above 40');
  assert.throws(() => settings.maxAlive = 3, TypeError, 'frozen');
  assert.throws(() => new HordeSettings({ ...HORDE, maxAlive: 41 }), /horde\.maxAlive/);
  assert.throws(() => new HordeSettings({ ...HORDE, maxDistance: 10 }), /maxDistance/);
  assert.throws(() => new HordeSettings({ ...HORDE, reclaimDistance: 30 }), /reclaimDistance/);
  assert.throws(() => new HordeSettings({ ...HORDE, types: { ghost: 1 } }), /horde\.types\.ghost/);
  assert.throws(() => new HordeSettings({ ...HORDE, types: { walker: 0 } }), /horde\.types/);
  assert.throws(() => new HordeSettings({ ...HORDE, directions: { front: 0, sides: 0, back: 0 } }), /directions/);
  assert.throws(() => new HordeSettings({ ...HORDE, route: [[0, 0]] }), /horde\.route/);
  assert.throws(() => new HordeSettings({ ...HORDE, arcs: { front: 180, back: 180 } }), /arcs/);
});

test('DirectionMix sends zombies front, sides and back in the proportions it is given', () => {
  const mix = new DirectionMix(HORDE.directions, HORDE.arcs);
  const rng = seeded(11);
  const counts = { front: 0, left: 0, right: 0, back: 0 };
  const total = 20000;
  for (let index = 0; index < total; index++) counts[mix.sectorOf(mix.pick(rng))]++;
  const share = name => counts[name] / total;
  assert.ok(Math.abs(share('front') - 0.45) < 0.02, `front ${share('front')}`);
  assert.ok(Math.abs(share('left') - 0.175) < 0.02, `left ${share('left')}`);
  assert.ok(Math.abs(share('right') - 0.175) < 0.02, `right ${share('right')}`);
  assert.ok(Math.abs(share('back') - 0.20) < 0.02, `back ${share('back')}`);
  assert.ok(share('front') > share('left') + share('right') - 0.01 && share('left') > share('back') - 0.05);
});

test('DirectionMix sectors follow the arcs and always answer a bearing in (-PI, PI]', () => {
  const mix = new DirectionMix({ front: 1, sides: 0, back: 1 }, { front: 60, back: 120 });
  const rng = seeded(3);
  for (let index = 0; index < 500; index++) {
    const bearing = mix.pick(rng);
    assert.ok(bearing > -Math.PI && bearing <= Math.PI);
    const sector = mix.sectorOf(bearing);
    assert.ok(sector === 'front' || sector === 'back', `no sides were asked for, got ${sector}`);
    if (sector === 'front') assert.ok(Math.abs(bearing) <= 30 * Math.PI / 180 + 1e-9);
    else assert.ok(Math.abs(bearing) >= 120 * Math.PI / 180 - 1e-9);
  }
  assert.equal(mix.sectorOf(Math.PI / 2), 'left');
  assert.equal(mix.sectorOf(-Math.PI / 2), 'right');
});

test('RouteGuide points along the road and swings round a corner before the player gets there', () => {
  const guide = new RouteGuide([[0, 0], [0, -100], [90, -100]], { lookAhead: 25 });
  const out = { x: 0, z: 0 };
  assert.equal(guide.length, 190);
  assert.equal(guide.progress(3, -40), 40);
  assert.deepEqual(guide.forward(0, -10, 2, out), { x: 0, z: -1 }, 'facing is ignored');
  const nearCorner = guide.forward(0, -90, 0, { x: 0, z: 0 });
  assert.ok(nearCorner.x > 0.3 && nearCorner.z < -0.3, 'turning toward +X already: ' + JSON.stringify(nearCorner));
  const afterCorner = guide.forward(40, -100, 0, { x: 0, z: 0 });
  assert.ok(afterCorner.x > 0.99);
  const end = guide.forward(90, -100, 0, { x: 0, z: 0 });
  assert.deepEqual([end.x, end.z], [1, 0], 'at the end it keeps the last direction');
  assert.throws(() => new RouteGuide([[0, 0]]), TypeError);
});

test('FacingGuide ahead is where the player looks', () => {
  const out = new FacingGuide().forward(5, 5, Math.PI / 2, { x: 0, z: 0 });
  assert.ok(Math.abs(out.x + 1) < 1e-9 && Math.abs(out.z) < 1e-9, 'a quarter turn left looks toward -X');
});

test('spawns land on the ring round the player, never closer than the minimum, and out of sight', () => {
  const ctx = field([player('p1', 0, 0)]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const spawns = [];
  spawnMany(director, ctx, 400, spawn => spawns.push(spawn));
  assert.equal(spawns.length, 400);
  for (const spawn of spawns) {
    const distance = Math.hypot(spawn.x, spawn.z);
    assert.ok(distance >= HORDE.minDistance - 1e-9 && distance <= HORDE.maxDistance + 1e-9, `distance ${distance}`);
    const looking = Math.abs(DirectionMix.wrap(Math.atan2(-spawn.x, -spawn.z) - 0)) <= HORDE.viewHalfAngle * Math.PI / 180;
    assert.ok(distance >= HORDE.fogDistance || !looking, `in plain view at ${distance} m`);
  }
});

test('with the player looking ahead a point in the open can be hidden only by fog; beside them it is outside their view', () => {
  const ctx = field([player('p1', 0, 0, 0)]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const ahead = [];
  const rest = [];
  spawnMany(director, ctx, 400, spawn => (Math.abs(spawn.x) < Math.abs(spawn.z) && spawn.z < 0 ? ahead : rest).push(spawn));
  assert.ok(ahead.length > 0 && rest.length > 0);
  for (const spawn of ahead) assert.ok(Math.hypot(spawn.x, spawn.z) >= HORDE.fogDistance, 'ahead only beyond the fog');
});

test('a wall between the player and the point hides it even close up', () => {
  // A long wall 10 m ahead (toward -Z) across the player's whole view: points behind it are unseen.
  const wall = new Aabb(-60, 0, -11, 60, 3, -10);
  const ctx = field([player('p1', 0, 0, 0)], { boxes: [wall] });
  const director = new AmbientHordeDirector({ ...HORDE, fogDistance: 1000, maxPathRatio: 30 });
  director.start(1, ctx);
  const spawns = [];
  spawnMany(director, ctx, 300, spawn => spawns.push(spawn));
  assert.ok(spawns.some(spawn => spawn.z < -11), 'some spawn behind the wall');
  for (const spawn of spawns) {
    const looking = Math.abs(Math.atan2(-spawn.x, -spawn.z)) <= HORDE.viewHalfAngle * Math.PI / 180;
    assert.ok(spawn.z < -11 || !looking, `visible spawn at ${spawn.x}, ${spawn.z}`);
  }
});

test('spawns follow the direction weights, measured from the road ahead and not from where the player looks', () => {
  // The player stands on a road heading to -Z but looks back over their shoulder (yaw PI).
  const guide = { route: [[0, 50], [0, -300]] };
  const ctx = field([player('p1', 0, 0, Math.PI)]);
  const director = new AmbientHordeDirector({ ...HORDE, ...guide, fogDistance: 1, viewHalfAngle: 1 });
  director.start(1, ctx);
  const mix = new DirectionMix(HORDE.directions, HORDE.arcs);
  const counts = { front: 0, left: 0, right: 0, back: 0 };
  spawnMany(director, ctx, 3000, spawn => counts[mix.sectorOf(bearingOf(spawn, { x: 0, z: 0 }, { x: 0, z: -1 }))]++);
  assert.ok(Math.abs(counts.front / 3000 - 0.45) < 0.04, JSON.stringify(counts));
  assert.ok(Math.abs(counts.back / 3000 - 0.20) < 0.04, JSON.stringify(counts));
  assert.ok(Math.abs((counts.left + counts.right) / 3000 - 0.35) < 0.04, JSON.stringify(counts));
  assert.ok(counts.left > 300 && counts.right > 300);
});

test('a point outside the level, inside a collider or walled off from the player is never used', () => {
  const walls = [new Aabb(-3, 0, -3, 3, 3, 3)]; // a box where the player stands is irrelevant; the ring is far outside
  const ctx = field([player('p1', 0, 0, 0)], { boxes: walls });
  ctx.collision.bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
  ctx.pathFinder = new PathFinder(ctx.collision);
  // A closed 45 m x 45 m room around a zombie-free corner: points inside it cannot reach the player.
  ctx.collision.add(new Aabb(10, 0, 10, 40, 3, 11));
  ctx.collision.add(new Aabb(10, 0, 10, 11, 3, 40));
  const director = new AmbientHordeDirector({ ...HORDE, fogDistance: 1, viewHalfAngle: 1 });
  director.start(1, ctx);
  spawnMany(director, ctx, 400, spawn => {
    assert.ok(Math.abs(spawn.x) <= 40 && Math.abs(spawn.z) <= 40, 'inside the level');
    assert.equal(ctx.collision.hit(spawn.x, spawn.z, ctx.pathFinder.radius, 0, ctx.pathFinder.height), null);
    assert.ok(ctx.pathFinder.findPath(spawn.x, spawn.z, 0, 0), `walkable to the player from ${spawn.x}, ${spawn.z}`);
  });
});

test('the number alive is capped, counts dead bodies as free, and grows with the players', () => {
  const ctx = field([player('p1', 0, 0)]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const result = {};
  ctx.enemies = Array.from({ length: 26 }, () => enemyAt(20, 0));
  director.update(60, ctx);
  assert.equal(director.nextSpawn(ctx, result), false, 'full');
  ctx.enemies[0] = enemyAt(20, 0, false);
  assert.equal(director.nextSpawn(ctx, result), true, 'a corpse leaves room');
  assert.ok(typeof result.type === 'string' && Number.isFinite(result.x));

  const crowd = field([player('p1', 0, 0), player('p2', 2, 0), player('p3', -2, 0)]);
  const bigger = new AmbientHordeDirector(HORDE);
  bigger.start(1, crowd);
  crowd.enemies = Array.from({ length: 33 }, () => enemyAt(20, 0));
  bigger.update(60, crowd);
  assert.equal(bigger.nextSpawn(crowd, result), true, 'three players allow 34');
  crowd.enemies.push(enemyAt(20, 0));
  bigger.update(60, crowd);
  assert.equal(bigger.nextSpawn(crowd, result), false);
});

test('spawns come one interval apart, the first at once, without banking missed time', () => {
  const ctx = field([player('p1', 0, 0)]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const result = {};
  assert.equal(director.nextSpawn(ctx, result), true);
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(0.79, ctx);
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(0.02, ctx);
  assert.equal(director.nextSpawn(ctx, result), true);
  director.update(100, ctx);
  assert.equal(director.nextSpawn(ctx, result), true);
  assert.equal(director.nextSpawn(ctx, result), false, 'a long pause does not owe extra spawns');
  assert.throws(() => director.update(-1, ctx), RangeError);
});

test('when no point fits it keeps quiet, tries again soon and never throws', () => {
  const ctx = field([player('p1', 0, 0)]);
  ctx.collision.add(new Aabb(-200, 0, -200, 200, 3, 200)); // everything is solid
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const result = {};
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(HORDE_RETRY_SECONDS - 0.01, ctx);
  assert.equal(director.nextSpawn(ctx, result), false);
  assert.equal(new AmbientHordeDirector(HORDE).nextSpawn(ctx, result), false, 'not started');
});

test('no one standing means no spawns; a downed player does not draw them', () => {
  const down = player('p1', 0, 0);
  down.downed = true;
  const ctx = field([down]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  assert.equal(director.nextSpawn(ctx, {}), false);
});

test('the types follow their weights', () => {
  const ctx = field([player('p1', 0, 0)]);
  const director = new AmbientHordeDirector(HORDE);
  director.start(1, ctx);
  const counts = { walker: 0, runner: 0, tank: 0, exploder: 0 };
  spawnMany(director, ctx, 2000, spawn => counts[spawn.type]++);
  assert.ok(Math.abs(counts.walker / 2000 - 0.55) < 0.05, JSON.stringify(counts));
  assert.ok(Math.abs(counts.runner / 2000 - 0.33) < 0.05, JSON.stringify(counts));
  assert.ok(counts.tank > 0 && counts.exploder > counts.tank);
  const onlyRunners = new AmbientHordeDirector({ ...HORDE, types: { runner: 1 } });
  onlyRunners.start(1, ctx);
  spawnMany(onlyRunners, ctx, 20, spawn => assert.equal(spawn.type, 'runner'));
});

test('a zombie left more than the reclaim distance behind every player is handed back; the rest stay', () => {
  const ctx = field([player('p1', 0, 0), player('p2', 0, -100)]);
  const director = new AmbientHordeDirector(HORDE);
  const near = enemyAt(10, 0);
  const nearSecond = enemyAt(0, -150); // 50 m from p2
  const behind = enemyAt(0, 70);        // 70 m from p1 and 170 m from p2
  const corpse = enemyAt(0, 500, false);
  ctx.enemies = [near, behind, nearSecond, corpse];
  assert.equal(director.nextReclaim(ctx), behind);
  ctx.enemies = [near, nearSecond, corpse];
  assert.equal(director.nextReclaim(ctx), null, 'a corpse is the pool\'s business, not the director\'s');
  behind.position.z = 59.9;
  ctx.enemies = [behind];
  assert.equal(director.nextReclaim(ctx), null);
  behind.position.z = 60.1;
  assert.equal(director.nextReclaim(ctx), behind);
  ctx.players.forEach(p => { p.damageable.alive = false; });
  assert.equal(director.nextReclaim(ctx), null, 'with everyone down nothing is handed back');
});

test('the director is open ended and the default WaveDirector is not', () => {
  assert.equal(new AmbientHordeDirector(HORDE).openEnded, true);
  assert.equal(new TimedWaveDirector({
    waves: [{ counts: { walker: 1, runner: 0, tank: 0, exploder: 0 }, spawnInterval: 1, maxAlive: 1, breakSeconds: 1 }],
    overflow: { addPerWave: { walker: 1, runner: 0, tank: 0, exploder: 0 } },
  }).openEnded, false);
  assert.equal(new TimedWaveDirector({
    waves: [{ counts: { walker: 1, runner: 0, tank: 0, exploder: 0 }, spawnInterval: 1, maxAlive: 1, breakSeconds: 1 }],
    overflow: { addPerWave: { walker: 1, runner: 0, tank: 0, exploder: 0 } },
  }).nextReclaim({ enemies: [enemyAt(0, 1000)], players: [] }), null);
});

test('Difficulty.horde scales how many are alive and how fast they come, and nothing else', () => {
  const same = new Difficulty({ count: 10, speed: 2 }).horde(HORDE);
  assert.deepEqual(same, HORDE);
  const harder = new Difficulty({ hordeScale: 1.5 }).horde(HORDE);
  assert.equal(harder.maxAlive, 39);
  assert.equal(harder.perExtraPlayer, 6);
  assert.ok(Math.abs(harder.spawnInterval - 0.8 / 1.5) < 1e-9);
  assert.equal(harder.minDistance, 18);
  assert.deepEqual(harder.types, HORDE.types);
  assert.equal(new Difficulty({ hordeScale: 3, maxAliveCap: 30 }).horde(HORDE).maxAlive, 30);
  assert.equal(new Difficulty({ hordeScale: 100, minSpawnInterval: 0.2 }).horde(HORDE).spawnInterval, 0.2);
  assert.throws(() => new Difficulty({ hordeScale: 0 }), RangeError);
  assert.equal(HORDE.maxAlive, 26, 'the level data is not changed');
});

test('chapter 1 keeps its zombies coming and has no waves; a level with neither block still uses the wave table', () => {
  const players = [{ id: 'p1', controller: { x: 0, z: 8 } }];
  const horde = createSession(ch1, { players, rng: seeded(5) });
  // Chapter 1 layers fixed groups (G54) over a thin ambient horde; the ambient part is the main one.
  assert.ok(horde.director instanceof LayeredDirector);
  assert.ok(horde.director.main instanceof AmbientHordeDirector);
  assert.ok(horde.director.parts[0] instanceof AmbushDirector);
  const { stream, ...noBlock } = ch3;
  const waves = createSession(noBlock, { players: [{ id: 'p1', controller: { x: 0, z: 8 } }], rng: seeded(5) });
  assert.ok(waves.director instanceof TimedWaveDirector);
  assert.equal(waves.director.openEnded, false);
  assert.equal(noBlock.horde, undefined);
  assert.equal(noBlock.stream, undefined);
  horde.dispose();
  waves.dispose();
});

test('a player running down chapter 1 meets a horde that does not run out and is never walled off', () => {
  const controller = { x: 0, y: 0, z: 8, yaw: 0 };
  const session = createSession(ch1, { players: [{ id: 'p1', controller }], rng: seeded(21) });
  const settings = session.director.settings;
  session.start();
  const waveEvents = [];
  session.context.events.on('wave.cleared', () => waveEvents.push('cleared'));
  const step = 1 / 30;
  let peak = 0;
  let farthest = 0;
  for (let tick = 0; tick < 60 * 30; tick++) {
    const walking = tick > 30 ? 6.5 * step : 0; // sprints toward the car along the road
    const target = session.context.players[0].controller;
    // Follow the road: down the first leg, then along the second.
    if (target.z > -100) target.z = Math.max(-100, target.z - walking);
    else target.x = Math.min(90, target.x + walking);
    session.update(step);
    const enemies = session.context.enemies;
    peak = Math.max(peak, enemies.filter(enemy => enemy.damageable.alive).length);
    for (const enemy of enemies) {
      farthest = Math.max(farthest, Math.hypot(enemy.position.x - target.x, enemy.position.z - target.z));
    }
    if (session.state !== 'playing') break;
  }
  assert.equal(session.wave, 1, 'never a second wave');
  assert.deepEqual(waveEvents, [], 'never a wave break');
  assert.ok(session.state === 'playing' || session.state === 'game-over');
  assert.ok(peak <= settings.maxAwakeFor(1) && peak >= 10, `peak alive ${peak}`);
  assert.ok(farthest <= settings.reclaimDistance + 8, `a zombie ${farthest} m away was kept`);
  session.dispose();
});

test('despawn hands a living zombie back to its pool without a death, a kill or an event', () => {
  const session = createSession(ch1, { players: [{ id: 'p1', controller: { x: 0, z: 8 } }], rng: seeded(9) });
  session.start();
  for (let tick = 0; tick < 30 && session.context.enemies.length === 0; tick++) session.update(1 / 30);
  const ctx = session.context;
  assert.equal(ctx.enemies.length, 1);
  const [enemy] = ctx.enemies;
  const seen = [];
  ctx.events.on('entity.died', detail => seen.push(detail));
  assert.equal(session.despawn(enemy), true);
  assert.equal(ctx.enemies.length, 0);
  assert.equal(enemy.active, false);
  assert.equal(session.kills, 0);
  assert.deepEqual(seen, []);
  assert.equal(session.despawn(enemy), false, 'not in the field any more');
  session.dispose();
});

test('a zombie that falls too far behind is removed by the session and its place is filled in front', () => {
  const controller = { x: 0, y: 0, z: 8, yaw: 0 };
  const session = createSession(ch1, { players: [{ id: 'p1', controller }], rng: seeded(4) });
  session.start();
  for (let tick = 0; tick < 30; tick++) session.update(1 / 30);
  const ctx = session.context;
  const before = new Set(ctx.enemies);
  assert.ok(before.size > 0);
  controller.z = -90; // a dash down the road: everything spawned so far is left 90 m behind
  session.update(1 / 30);
  const reclaim = session.director.settings.reclaimDistance;
  for (const enemy of before) {
    assert.ok(!ctx.enemies.includes(enemy) || Math.hypot(enemy.position.x, enemy.position.z + 90) <= reclaim, 'left-behind zombies are gone');
  }
  session.dispose();
});

test('ReachObjective names the goal and the top line and never ends the game; others show nothing, never the zombie count', async () => {
  const { Objectives } = await import('../web/js/game/objectives/Objectives.js');
  const { EndlessObjective } = await import('../web/js/game/objectives/EndlessObjective.js');
  const { StatusLine } = await import('../web/js/ui/hud/StatusLine.js');
  const { I18n } = await import('../web/js/i18n/I18n.js');
  const reach = Objectives.standard().create(ch1.objective);
  assert.equal(reach.statusLine, 'status.findCar');
  assert.equal(reach.goal, 'chapter.ch1.goal');
  assert.equal(reach.status, null);
  assert.equal(new EndlessObjective().statusLine, null);
  assert.equal(Objectives.standard().create(ch2.objective).statusLine, null);

  const status = { canRestart: false, state: 'playing', enemies: 12, breakSeconds: 0, statusLine: 'status.findCar' };
  assert.equal(StatusLine.describe(status, new I18n({ locale: 'zh-TW' })), '找到裝甲車');
  assert.equal(StatusLine.describe(status, new I18n({ locale: 'en' })), 'FIND THE ARMORED CAR');
  assert.equal(StatusLine.describe({ ...status, statusLine: null }, new I18n({ locale: 'zh-TW' })), '');
  assert.equal(StatusLine.describe({ ...status, statusLine: undefined }, new I18n({ locale: 'zh-TW' })), '');
  assert.equal(StatusLine.describe({ ...status, state: 'lobby' }, new I18n({ locale: 'zh-TW' })), '點一下開始');
});

test('the same top line reaches an online client: the server writes it into the snapshot and the client status reads it', async () => {
  const { SnapshotWriter } = await import('../server/game/SnapshotWriter.js');
  const { PlayerStatus } = await import('../web/js/ui/hud/PlayerStatus.js');
  const session = createSession(ch1, { players: [{ id: 'p1', controller: { x: 0, z: 8 } }], rng: seeded(2) });
  session.start();
  session.update(1 / 30);
  const frame = new SnapshotWriter().frame(session, { tick: 1, time: 0 });
  assert.equal(frame.line, 'status.findCar');
  assert.equal(frame.goal, 'chapter.ch1.goal');
  assert.equal(new PlayerStatus().read(session, 'p1').statusLine, 'status.findCar');
  const other = createSession(ch2, { players: [{ id: 'p1', controller: { x: 0, z: 8 } }], rng: seeded(2) });
  assert.equal(new SnapshotWriter().frame(other, { tick: 1, time: 0 }).line, null);
  session.dispose();
  other.dispose();
});
