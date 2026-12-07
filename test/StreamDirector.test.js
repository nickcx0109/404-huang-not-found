import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { StreamDirector, STREAM_RETRY_SECONDS, STREAM_PLAYER_CLEARANCE } from '../web/js/game/StreamDirector.js';
import { StreamSettings } from '../web/js/game/StreamSettings.js';
import { WaveDirector } from '../web/js/game/WaveDirector.js';
import { TimedWaveDirector } from '../web/js/game/TimedWaveDirector.js';
import { AmbientHordeDirector } from '../web/js/game/AmbientHordeDirector.js';
import { DIRECTOR_CHOICES, createDirector } from '../web/js/game/directors.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { createSession } from '../web/js/game/createSession.js';
import { LevelData } from '../web/js/LevelData.js';
import { LEGACY_CH1_HORDE } from './support/ch1AmbientHorde.js';

const load = name => JSON.parse(readFileSync(new URL(`../web/levels/${name}.json`, import.meta.url), 'utf8'));
const ch1 = load('ch1');
const ch2 = load('ch2');
const ch3 = load('ch3');

const STREAM = Object.freeze({
  maxAlive: 6, perExtraPlayer: 2, spawnInterval: 1.5, types: { walker: 60, runner: 28, tank: 4, exploder: 8 },
});

function context(areas = [{ x: 5, z: 5, r: 1 }], rng = () => 0.5) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  return new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: areas }, markers: [] }, rng });
}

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

const living = count => Array.from({ length: count }, () => ({ damageable: { alive: true } }));

test('StreamSettings keeps the validated numbers and scales the cap with players up to the limit', () => {
  const settings = new StreamSettings(STREAM);
  assert.equal(settings.maxAlive, 6);
  assert.equal(settings.maxAliveFor(1), 6);
  assert.equal(settings.maxAliveFor(3), 10);
  assert.equal(new StreamSettings({ ...STREAM, maxAlive: 38 }).maxAliveFor(4), 40, 'never above the horde limit');
  assert.equal(new StreamSettings({ ...STREAM, perExtraPlayer: undefined }).perExtraPlayer, 0);
  assert.ok(Object.isFrozen(settings));
});

test('StreamSettings rejects bad numbers with the field path', () => {
  const bad = (change, pattern) => assert.throws(() => new StreamSettings({ ...STREAM, ...change }), pattern);
  assert.throws(() => new StreamSettings(null), /stream must be an object/);
  bad({ maxAlive: 0 }, /stream\.maxAlive/);
  bad({ maxAlive: 41 }, /stream\.maxAlive/);
  bad({ maxAlive: NaN }, /stream\.maxAlive/);
  bad({ perExtraPlayer: -1 }, /stream\.perExtraPlayer/);
  bad({ spawnInterval: 0 }, /stream\.spawnInterval/);
  bad({ types: undefined }, /stream\.types/);
  bad({ types: { ghost: 1 } }, /stream\.types\.ghost/);
  bad({ types: { walker: -1 } }, /stream\.types\.walker/);
  bad({ types: { walker: 0 } }, /positive weight/);
});

test('StreamDirector is an open-ended WaveDirector', () => {
  const director = new StreamDirector(STREAM);
  assert.ok(director instanceof WaveDirector);
  assert.equal(director.openEnded, true);
  assert.equal(director.nextReclaim(context()), null);
  assert.ok(director.settings instanceof StreamSettings);
});

test('StreamDirector needs zombie spawn areas', () => {
  assert.throws(() => new StreamDirector(STREAM).start(1, context([])), /spawn areas/);
});

test('StreamDirector spawns one per interval, first at once, and never banks missed intervals', () => {
  const ctx = context();
  const director = new StreamDirector(STREAM);
  const result = {};
  director.start(1, ctx);
  assert.equal(director.nextSpawn(ctx, result), true);
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(1.49, ctx);
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(0.01, ctx);
  assert.equal(director.nextSpawn(ctx, result), true);
  director.update(100, ctx);
  assert.equal(director.nextSpawn(ctx, result), true);
  assert.equal(director.nextSpawn(ctx, result), false, 'a long pause buys only one spawn');
  assert.throws(() => director.update(-1, ctx), RangeError);
});

test('StreamDirector never ends: it keeps spawning after any number of zombies', () => {
  const ctx = context([{ x: 5, z: 5, r: 2 }], seeded(3));
  const director = new StreamDirector(STREAM);
  const result = {};
  director.start(1, ctx);
  let spawned = 0;
  for (let step = 0; step < 500; step++) {
    director.update(1.5, ctx);
    if (director.nextSpawn(ctx, result)) spawned++;
  }
  assert.equal(spawned, 500);
});

test('StreamDirector stops at maxAlive (dead bodies do not count) and grows with players', () => {
  const ctx = context();
  const director = new StreamDirector(STREAM);
  const result = {};
  director.start(1, ctx);
  ctx.enemies = [...living(6), { damageable: { alive: false } }];
  assert.equal(director.nextSpawn(ctx, result), false);
  ctx.enemies = living(5);
  assert.equal(director.nextSpawn(ctx, result), true);
  director.update(10, ctx);
  ctx.players.push({}, {}, {});
  ctx.enemies = living(9);
  assert.equal(director.nextSpawn(ctx, result), true, 'three players allow ten');
  director.update(10, ctx);
  ctx.enemies = living(10);
  assert.equal(director.nextSpawn(ctx, result), false);
});

test('StreamDirector spawns inside the areas, in bounds and clear of walls', () => {
  const ctx = context([{ x: -5, z: 0, r: 2 }, { x: 8, z: 8, r: 3 }], seeded(9));
  ctx.collision.add(new Aabb(-6, 0, -1, -4, 3, 1, 'wall')); // a box over part of the first area
  const director = new StreamDirector(STREAM);
  const result = {};
  director.start(1, ctx);
  for (let index = 0; index < 200; index++) {
    director.update(2, ctx);
    assert.equal(director.nextSpawn(ctx, result), true);
    const near = ctx.level.spawns.zombies.some(area => Math.hypot(result.x - area.x, result.z - area.z) <= area.r + 1e-9);
    assert.ok(near, 'inside an area');
    assert.ok(Math.abs(result.x) <= 10 && Math.abs(result.z) <= 10);
    assert.ok(!ctx.collision.hit(result.x, result.z, ctx.pathFinder.radius, 0, ctx.pathFinder.height));
    assert.equal(result.y, 0);
  }
});

test('StreamDirector retries soon when every sample is blocked', () => {
  const ctx = context([{ x: 5, z: 5, r: 0.5 }]);
  ctx.collision.add(new Aabb(2, 0, 2, 8, 3, 8, 'block'));
  const director = new StreamDirector(STREAM);
  const result = {};
  director.start(1, ctx);
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(STREAM_RETRY_SECONDS - 0.01, ctx);
  assert.equal(director.nextSpawn(ctx, result), false);
  director.update(0.02, ctx);
  ctx.collision.boxes.length = 0; // the way is free again
  assert.equal(director.nextSpawn(ctx, result), true);
});

test('StreamDirector never spawns a zombie on top of a player standing in a spawn area', () => {
  const ctx = context([{ x: 5, z: 5, r: 2 }, { x: -5, z: -5, r: 2 }], seeded(3));
  ctx.players.push({ position: { x: 5, y: 0, z: 5 } }); // right in the middle of the first area
  const director = new StreamDirector(STREAM);
  const result = {};
  director.start(1, ctx);
  let spawned = 0;
  for (let index = 0; index < 200; index++) {
    director.update(2, ctx);
    if (!director.nextSpawn(ctx, result)) continue;
    spawned++;
    assert.ok(Math.hypot(result.x - 5, result.z - 5) >= STREAM_PLAYER_CLEARANCE, 'kept clear of the player');
  }
  assert.ok(spawned > 150, 'the other area still spawns');
});

test('StreamDirector draws kinds by weight and skips kinds with weight 0', () => {
  const ctx = context([{ x: 5, z: 5, r: 2 }], seeded(21));
  const director = new StreamDirector(STREAM);
  const result = {};
  const counts = { walker: 0, runner: 0, tank: 0, exploder: 0 };
  director.start(1, ctx);
  for (let index = 0; index < 4000; index++) {
    director.update(2, ctx);
    director.nextSpawn(ctx, result);
    counts[result.type]++;
  }
  assert.ok(counts.walker > counts.runner && counts.runner > counts.exploder && counts.exploder > counts.tank);
  assert.ok(Math.abs(counts.walker / 4000 - 0.6) < 0.04);
  assert.ok(counts.tank > 0);

  const only = new StreamDirector({ ...STREAM, types: { runner: 1 } });
  only.start(1, ctx);
  for (let index = 0; index < 50; index++) {
    only.update(2, ctx);
    only.nextSpawn(ctx, result);
    assert.equal(result.type, 'runner');
  }
  // The very top of the roll still lands on a kind with weight.
  const edge = new StreamDirector({ ...STREAM, types: { runner: 1, tank: 1 } });
  assert.equal(edge._pickType(() => 0.999999), 'tank');
});

test('Difficulty.horde scales a stream block like a horde', () => {
  const scaled = new Difficulty({ count: 10, hordeScale: 1.5 }).horde(STREAM);
  assert.equal(scaled.maxAlive, 9);
  assert.equal(scaled.perExtraPlayer, 3);
  assert.equal(scaled.spawnInterval, 1);
  assert.deepEqual(scaled.types, STREAM.types);
});

test('the director table picks ambush, then horde, then stream, else the wave table', () => {
  assert.deepEqual(DIRECTOR_CHOICES.map(choice => choice.block), ['ambush', 'horde', 'stream']);
  const difficulty = new Difficulty({ count: 10 });
  assert.ok(createDirector({ horde: ch1.horde }, difficulty) instanceof AmbientHordeDirector);
  assert.ok(createDirector({ stream: STREAM }, difficulty) instanceof StreamDirector);
  assert.ok(createDirector({}, difficulty) instanceof TimedWaveDirector);
  assert.ok(createDirector({ horde: ch1.horde, stream: STREAM }, difficulty) instanceof AmbientHordeDirector, 'horde first');
});

test('chapter 2 streams zombies at a lower density than chapter 1; chapter 3 is lighter again', () => {
  const settings = new StreamSettings(ch2.stream);
  // Compared with chapter 1's ambient horde before G54: chapter 1 now keeps a thin trickle and fixed groups instead.
  assert.ok(settings.maxAlive < LEGACY_CH1_HORDE.maxAlive);
  // G90: chapter 2 spawns ten times faster than it used to (0.14 s), but the cap on how many are alive still keeps it thinner.
  assert.ok(ch2.stream.perExtraPlayer < LEGACY_CH1_HORDE.perExtraPlayer);
  const players = [{ id: 'p1', controller: { x: 0, z: 8 } }];
  const session = createSession(ch2, { players, rng: seeded(5) });
  assert.ok(session.director instanceof StreamDirector);
  assert.equal(session.director.openEnded, true);
  assert.equal(new LevelData(ch2).stream.maxAlive, ch2.stream.maxAlive);
  session.dispose();
});

test('chapter 3 floors 1 and 2 stream fewer zombies than chapter 2, with fewer extra ones per player', () => {
  const two = new StreamSettings(ch2.stream);
  for (const name of ['ch3', 'ch3_2f']) {
    const data = load(name);
    const settings = new StreamSettings(data.stream);
    assert.ok(settings.maxAlive < two.maxAlive, name + ' max alive');
    assert.ok(settings.maxAliveFor(4) < two.maxAliveFor(4), name + ' max alive with four players');
    assert.ok(settings.spawnInterval > two.spawnInterval, name + ' spawn interval');
    assert.ok(data.stream.perExtraPlayer <= ch2.stream.perExtraPlayer, name + ' per extra player');
    const session = createSession(data, { players: [{ id: 'p1', controller: { x: 0, z: 8 } }], rng: seeded(5) });
    assert.ok(session.director instanceof StreamDirector, name + ' uses the stream');
    session.dispose();
  }
  assert.deepEqual(new LevelData(ch1).stream, null);
});

test('the chapter 3 roof has no stream: the boss fight brings its own enemies', () => {
  const roof = load('ch3_roof');
  assert.equal(roof.stream, undefined);
  assert.equal(new LevelData(roof).stream, null);
});

test('a chapter 2 session keeps spawning with no wave break, within maxAlive', () => {
  const session = createSession(ch2, {
    players: [{ id: 'p1', controller: { x: 0, z: 8 } }], rng: seeded(11),
  });
  session.start();
  let peak = 0;
  let broke = false;
  const player = session.context.players[0];
  for (let step = 0; step < 30 * 70; step++) {
    player.damageable.health = player.damageable.maxHealth;
    session.update(1 / 30);
    if (session.state !== 'playing') broke = true;
    peak = Math.max(peak, session.context.enemies.filter(enemy => enemy.damageable.alive).length);
  }
  assert.equal(broke, false);
  assert.ok(peak > 0 && peak <= ch2.stream.maxAlive);
  session.dispose();
});
