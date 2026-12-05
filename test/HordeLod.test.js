import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { DormantHorde } from '../web/js/game/horde/DormantHorde.js';
import { HordeLod } from '../web/js/game/horde/HordeLod.js';
import { FrontDensity } from '../web/js/game/horde/FrontDensity.js';
import { createGuide } from '../web/js/game/horde/ForwardGuide.js';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { ambientChapterOne } from './support/ch1AmbientHorde.js';

const load = name => JSON.parse(readFileSync(new URL(`../web/levels/${name}.json`, import.meta.url), 'utf8'));
const ch1 = ambientChapterOne(); // the pre-G54 ambient horde: these tests are about FrontDensity, HordeLod and the director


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

/** A chapter 1 session with one player at (x, z) looking down the road; the director's own spawns are silenced. */
function road({ x = 0, z = -40, players = 1 } = {}) {
  const controllers = Array.from({ length: players }, (_, index) => ({ x: x + index, y: 0, z, yaw: 0 }));
  const session = createSession(ch1, {
    players: controllers.map((controller, index) => ({ id: 'p' + (index + 1), controller })), rng: seeded(5),
  });
  session.start();
  session.director.nextSpawn = () => false;
  session.update(1 / 30); // the first step begins the wave
  return { session, ctx: session.context, controller: controllers[0], controllers };
}

function put(session, type, x, z) {
  const enemy = session.factory.create(type, { x, z });
  session.context.enemies.push(enemy);
  return enemy;
}

/** Runs the session for `seconds` of game time, one 1/30 s step at a time. */
function run(session, seconds) {
  for (let tick = 0; tick < Math.round(seconds * 30); tick++) session.update(1 / 30);
}

const awake = ctx => ctx.enemies.filter(enemy => enemy.active && enemy.damageable.alive).length;

test('HordeSettings validates the front and rest blocks and names the field that is wrong', () => {
  const settings = new HordeSettings(ch1.horde);
  assert.equal(settings.maxAwake, 40);
  assert.equal(settings.maxAwakeFor(1), 40);
  assert.equal(settings.maxAwakeFor(3), 48, 'never above the hard limit');
  assert.equal(settings.rest.maxDormant, 120);
  assert.equal(settings.front.target, 14);
  const plain = new HordeSettings({ ...ch1.horde, front: undefined, rest: undefined, maxAwake: undefined, pathSearchesPerStep: undefined });
  assert.equal(plain.front, null);
  assert.equal(plain.rest, null);
  assert.equal(plain.maxAwake, plain.maxAlive);
  assert.equal(plain.pathSearchesPerStep, null);
  const bad = (change, pattern) => assert.throws(() => new HordeSettings({ ...ch1.horde, ...change }), pattern);
  bad({ maxAwake: 10 }, /maxAwake/);
  bad({ maxAwake: 80 }, /maxAwake/);
  bad({ front: { ...ch1.horde.front, target: 99 } }, /front\.target|maxAwake/);
  bad({ front: { ...ch1.horde.front, maxDistance: 60 } }, /front\.maxDistance/);
  bad({ rest: { ...ch1.horde.rest, sleepDistance: 30 } }, /sleepDistance/);
  bad({ rest: { ...ch1.horde.rest, sleepDistance: 70 } }, /sleepDistance/);
  bad({ rest: { ...ch1.horde.rest, wakeDistance: 40 } }, /wakeDistance/);
  bad({ rest: { ...ch1.horde.rest, maxDormant: 5000 } }, /maxDormant/);
  bad({ rest: { ...ch1.horde.rest, drift: 3 } }, /drift/);
});

test('DormantHorde stores a few numbers per zombie, hands slots back, and drops the farthest when full', () => {
  const dormant = new DormantHorde(3);
  const players = [{ damageable: { alive: true }, controller: { x: 0, z: 0 } }];
  dormant.add('walker', 0, -40, 100, 3.8, players);
  dormant.add('runner', 0, -90, 50, 6.8, players);
  dormant.add('tank', 0, -50, 240, 2, players);
  assert.equal(dormant.size, 3);
  dormant.add('exploder', 0, -45, 50, 4.2, players);
  assert.equal(dormant.size, 3, 'capacity holds');
  assert.equal(dormant.forgotten, 1);
  const types = [0, 1, 2].map(index => dormant.at(index).type).sort();
  assert.deepEqual(types, ['exploder', 'tank', 'walker'], 'the one 90 m away was forgotten');
  dormant.removeAt(0);
  assert.equal(dormant.size, 2);
  dormant.clear();
  assert.equal(dormant.size, 0);
  assert.throws(() => new DormantHorde(0), RangeError);
});

test('DormantHorde drift walks records toward the nearest player and the walls stop them', () => {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
  const players = [{ damageable: { alive: true }, controller: { x: 0, z: 0 } }];
  const dormant = new DormantHorde(5);
  dormant.add('walker', 0, -40, 100, 4, players);
  dormant.drift(2, players, collision, 0.4, 1.8, 1);
  assert.ok(Math.abs(dormant.at(0).z - -32) < 1e-6, 'eight metres in two seconds at speed 4: ' + dormant.at(0).z);
  dormant.drift(2, players, collision, 0.4, 1.8, 0);
  assert.ok(Math.abs(dormant.at(0).z - -32) < 1e-6, 'scale 0 means they stay');
  const walled = new CollisionWorld();
  walled.bounds = collision.bounds;
  walled.add(new Aabb(-20, 0, -30, 20, 3, -28));
  const behind = new DormantHorde(5);
  behind.add('walker', 0, -40, 100, 4, players);
  behind.drift(5, players, walled, 0.4, 1.8, 1);
  assert.ok(behind.at(0).z < -30.3, 'stopped by the wall: ' + behind.at(0).z);
  const close = new DormantHorde(5);
  close.add('walker', 0, -0.8, 100, 4, players);
  close.drift(5, players, collision, 0.4, 1.8, 1);
  assert.ok(Math.hypot(close.at(0).x, close.at(0).z) >= 0.5 - 1e-6, 'never on top of the player');
});

test('an ambient chapter 1 style horde has resting and front density; chapters 2 and 3 have neither and still use waves', () => {
  const { session } = road();
  assert.ok(session.lod instanceof HordeLod);
  assert.ok(session.director.front instanceof FrontDensity);
  assert.equal(session.context.pathBudget.perStep, 3);
  session.dispose();
  for (const name of ['ch2', 'ch3']) {
    const other = createSession(load(name), { players: [{ id: 'p1', controller: { x: 0, y: 0, z: 0, yaw: 0 } }], rng: seeded(1) });
    assert.equal(other.lod, null, name);
    assert.equal(other.director.front ?? null, null, name);
    assert.equal(other.context.pathBudget.perStep, Infinity, name + ' keeps searching without a limit');
    other.dispose();
  }
});

test('a zombie far behind and out of sight rests, and takes no slot, no mesh and no snapshot entry', () => {
  const { session, ctx } = road({ z: -40 });
  const behind = put(session, 'walker', 0, -40 + 45);
  run(session, 0.5);
  assert.equal(ctx.enemies.includes(behind), false, 'left the field');
  assert.equal(behind.active, false);
  assert.equal(session.lod.dormant.size, 1);
  assert.equal(session.lod.stats.rested, 1);
  const record = session.lod.dormant.at(0);
  assert.equal(record.type, 'walker');
  assert.equal(session.kills, 0, 'resting is not dying');
  session.dispose();
});

test('a zombie that is near, or on the road ahead, or inside the fog never rests', () => {
  const { session, ctx } = road({ z: -40 });
  const near = put(session, 'walker', 0, -40 + 20);
  const nearAhead = put(session, 'walker', 0, -40 - 20);
  const farAhead = put(session, 'runner', 0, -40 - 45);
  const farBehind = put(session, 'walker', 0, -40 + 40);
  session.lod.update(1, session);
  assert.ok(ctx.enemies.includes(near));
  assert.ok(ctx.enemies.includes(nearAhead));
  assert.ok(ctx.enemies.includes(farAhead), 'ahead along the road: it is coming at you, not left behind');
  assert.equal(ctx.enemies.includes(farBehind), false);
  assert.equal(session.lod.dormant.size, 1);
  session.dispose();
});

test('with several players a zombie rests only when it is far from all of them', () => {
  const { session, ctx, controllers } = road({ z: -40, players: 2 });
  controllers[1].z = -40 + 25; // the second player stands in the south
  const guarded = put(session, 'walker', 0, -40 + 45);
  session.lod.update(1, session);
  assert.ok(ctx.enemies.includes(guarded), '20 m from the second player: not far from everyone');
  controllers[1].z = -40 - 10;
  session.lod.update(1, session);
  assert.equal(ctx.enemies.includes(guarded), false);
  session.dispose();
});

test('resting zombies do not use up the cap, so the director keeps spawning in front', () => {
  const { session, ctx } = road({ z: -40 });
  const settings = session.director.settings;
  const cap = settings.maxAliveFor(1);
  delete session.director.nextSpawn; // back to the class's own method
  const herd = [];
  for (let index = 0; index < cap; index++) herd.push(put(session, 'walker', (index % 5) - 2, -40 + 42 + index * 0.5));
  assert.equal(ctx.enemies.length, cap);
  session.lod.update(1, session);
  assert.equal(ctx.enemies.length, 0, 'a whole herd left behind rests');
  assert.equal(session.lod.dormant.size, cap);
  const director = session.director;
  const result = {};
  let spawned = 0;
  for (let guard = 0; guard < 60 && spawned < 3; guard++) {
    director.update(2, ctx);
    if (director.nextSpawn(ctx, result)) { spawned++; put(session, result.type, result.x, result.z); }
  }
  assert.ok(spawned >= 3, 'new zombies still come: ' + spawned);
  session.dispose();
});

test('the dormant store never holds more than its limit and forgets the farthest', () => {
  const { session } = road({ z: -40 });
  const limit = session.director.settings.rest.maxDormant;
  for (let index = 0; index < limit + 30; index++) {
    session.lod.dormant.add('walker', index % 20, -40 + 35 + index * 0.2, 100, 3.8, session.context.players);
  }
  assert.equal(session.lod.dormant.size, limit);
  assert.equal(session.lod.dormant.forgotten, 30);
  session.dispose();
});

test('when the player comes back a resting zombie wakes with its type, health and nowhere near its old spot lost', () => {
  const { session, ctx, controller } = road({ z: -40 });
  const walker = put(session, 'walker', 0, -40 + 45);
  walker.damageable.health = 37;
  session.lod.update(1, session);
  assert.equal(session.lod.dormant.size, 1);
  controller.z = -40 + 45 - 20; // turns round and walks back: now 20 m away
  const events = [];
  ctx.events.on('enemy.spawned', detail => events.push(detail));
  session.lod.update(1, session);
  assert.equal(session.lod.dormant.size, 0);
  assert.equal(session.lod.stats.woken, 1);
  const [back] = ctx.enemies;
  assert.ok(back.active && back.damageable.alive);
  assert.equal(back.type, 'walker');
  assert.equal(back.damageable.health, 37, 'wounds are remembered');
  assert.ok(Math.hypot(back.position.x, back.position.z - (-40 + 45)) < 2 * back.speed + 1, 'it is about where it rested (plus the drift of two seconds)');
  assert.deepEqual(events, [], 'waking is not a spawn: no spawn sound');
  session.dispose();
});

test('resting zombies between the wake and sleep distances stay where they are', () => {
  const { session, ctx, controller } = road({ z: -40 });
  put(session, 'walker', 0, -40 + 45);
  session.lod.update(1, session);
  const { wakeDistance, sleepDistance } = session.director.settings.rest;
  controller.z = -40 + 45 - (wakeDistance + sleepDistance) / 2;
  session.lod.dormant.at(0).z = 5;
  session.lod.dormant.at(0).x = 0;
  session.lod.update(0.25, session);
  assert.equal(ctx.enemies.length, 0);
  assert.equal(session.lod.dormant.size, 1, 'no flicker between the two distances');
  session.dispose();
});

test('waking is nearest first, a few per check, and never above the awake cap', () => {
  const { session, ctx, controller } = road({ z: -40 });
  const settings = session.director.settings;
  const lod = session.lod;
  for (let index = 0; index < 8; index++) lod.dormant.add('walker', 0, -40 + 10 + index, 100, 3.8, ctx.players);
  lod.update(0.25, session);
  assert.equal(awake(ctx), settings.rest.wakePerCheck, 'three at a time');
  const woken = ctx.enemies.map(enemy => enemy.position.z);
  assert.ok(Math.max(...woken) <= -26, 'the nearest three (10 to 12 m away) went first: ' + woken);
  // Fill the field to the cap: nobody more wakes.
  while (awake(ctx) < settings.maxAwakeFor(1)) put(session, 'walker', 0, -40 - 20 - ctx.enemies.length * 0.1);
  const before = lod.dormant.size;
  lod.update(1, session);
  assert.equal(lod.dormant.size, before);
  assert.equal(awake(ctx), settings.maxAwakeFor(1));
  assert.ok(controller);
  session.dispose();
});

test('a record inside a wall does not wake there', () => {
  const { session, ctx, controller } = road({ z: -40 });
  const lod = session.lod;
  // Any spot inside a collider of the level within wake range of the player.
  let spot = null;
  for (let z = -60; z < -20 && !spot; z += 0.5) for (let x = -20; x < 20 && !spot; x += 0.5) {
    if (ctx.collision.hit(x, z, ctx.pathFinder.radius, 0, ctx.pathFinder.height)) spot = { x, z };
  }
  assert.ok(spot, 'chapter 1 has solid things near the start of the road');
  lod.dormant.add('walker', spot.x, spot.z, 100, 3.8, ctx.players);
  controller.x = spot.x;
  controller.z = spot.z + 10;
  lod.wakeNear(session, ctx.players);
  assert.equal(ctx.enemies.length, 0);
  assert.equal(lod.dormant.size, 1);
  session.dispose();
});

test('FrontDensity counts living zombies in the zone ahead and names the thinner front', () => {
  const { session, ctx, controllers } = road({ z: -40, players: 2 });
  controllers[1].x = 60; // the second player stands far away from the zombies below
  const front = session.director.front;
  const guide = createGuide(session.director.settings);
  for (let index = 0; index < 5; index++) put(session, 'walker', index - 2, -40 - 25);
  put(session, 'walker', 0, -40 - 5);   // too close
  put(session, 'walker', 0, -40 - 60);  // too far
  put(session, 'walker', 0, -40 + 25);  // behind
  const dead = put(session, 'walker', 0, -40 - 25);
  dead.damageable.health = 0;
  const standing = ctx.players.filter(player => player.damageable.alive);
  assert.equal(front.count(ctx, controllers[0], { x: 0, z: -1 }), 5);
  assert.equal(front.survey(ctx, standing, guide), true, '5 of 12: short');
  assert.equal(front.missing, front.target - 0 > 0 ? front.missing : 0);
  assert.ok(front.missing >= front.target - 5, 'the player with the thinner front is the anchor: ' + front.missing);
  assert.equal(front.anchor, controllers[1], 'the second player has nobody in front of them');
  session.dispose();
});

test('a thin front is topped up past maxAlive, but never past the awake cap', () => {
  const { session, ctx } = road({ z: -40 });
  const director = session.director;
  delete director.nextSpawn; // back to the class's own method
  const settings = director.settings;
  // Chapter 1 starts thin (horde.ramp): its caps here are the ramp's share of the full ones.
  const maxAlive = director.ramp.count(settings.maxAliveFor(1));
  const maxAwake = director.ramp.count(settings.maxAwakeFor(1));
  assert.ok(maxAwake > maxAlive);
  for (let index = 0; index < maxAlive; index++) put(session, 'walker', 40 + index * 0.3, -40 + 3);
  assert.equal(ctx.enemies.length, maxAlive);
  director.start(1, ctx);
  const result = {};
  let spawned = false;
  for (let attempt = 0; attempt < 20 && !spawned; attempt++) {
    director.update(2, ctx); // a point can fail now and then (walls, a long way round): it tries again shortly
    spawned = director.nextSpawn(ctx, result);
  }
  assert.equal(spawned, true, 'the ordinary cap is full but the road ahead is empty');
  assert.equal(director._topUp, true);
  const zone = Math.hypot(result.x - ctx.players[0].controller.x, result.z - ctx.players[0].controller.z);
  assert.ok(zone >= settings.front.minDistance && zone <= settings.front.maxDistance, 'inside the zone: ' + zone);
  while (ctx.enemies.length < maxAwake) put(session, 'walker', 40 + ctx.enemies.length * 0.3, -40 + 3);
  director.update(5, ctx);
  assert.equal(director.nextSpawn(ctx, {}), false, 'at the awake cap nothing more comes');
  session.dispose();
});

test('running down chapter 1 keeps the awake count under its cap and the resting store under its limit', () => {
  const controller = { x: 0, y: 0, z: 8, yaw: 0 };
  const session = createSession(ch1, { players: [{ id: 'p1', controller }], rng: seeded(33) });
  const { maxDormant } = session.director.settings.rest;
  const cap = session.director.settings.maxAwakeFor(1);
  session.start();
  const player = session.context.players[0];
  player.damageable.maxHealth = player.damageable.health = 1e6; // this checks the horde, not survival
  let peak = 0;
  let spawnedLate = 0;
  const spawnTimes = [];
  session.context.events.on('enemy.spawned', () => spawnTimes.push(session.context.time));
  for (let tick = 0; tick < 50 * 30; tick++) {
    if (tick > 30) controller.z = Math.max(-100, controller.z - 7 * (1 / 30));
    session.update(1 / 30);
    peak = Math.max(peak, awake(session.context));
    assert.ok(session.lod.dormant.size <= maxDormant);
  }
  for (const time of spawnTimes) if (time > 30) spawnedLate++;
  assert.ok(peak <= cap, `awake peak ${peak} over ${cap}`);
  assert.ok(spawnedLate >= 8, 'zombies keep coming after half a minute of running: ' + spawnedLate);
  session.dispose();
});
