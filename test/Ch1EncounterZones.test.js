import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { createDirector, DIRECTOR_CHOICES } from '../web/js/game/directors.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { LayeredDirector } from '../web/js/game/LayeredDirector.js';
import { AmbientHordeDirector } from '../web/js/game/AmbientHordeDirector.js';
import { EncounterZones } from '../web/js/game/EncounterZones.js';
import { ZoneSettings } from '../web/js/game/horde/ZoneSettings.js';
import { ZoneRamp } from '../web/js/game/horde/ZoneRamp.js';
import { RouteHordeRamp } from '../web/js/game/horde/HordeRamp.js';
import { EVENTS } from '../web/js/game/events.js';

const read = name => JSON.parse(readFileSync(new URL(`../web/levels/${name}.json`, import.meta.url), 'utf8'));
const ch1 = read('ch1');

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

test('chapter 1 asks for zones whose groups all exist and cover the fixed groups exactly once', () => {
  const zoned = ch1.horde.zones.list.flatMap(zone => zone.groups).sort();
  assert.deepEqual(zoned, ch1.ambush.groups.map(group => group.id).sort());
  const trickle = new ZoneSettings(ch1.horde.zones).trickle;
  assert.equal(trickle.quietSeconds, 18, 'a breather before the batches start');
  assert.equal(trickle.interval, 6);
  assert.deepEqual([1, 2, 3].map(n => trickle.batchFor(n)), [4, 7, 10], 'a batch of 4, plus 3 for each extra player');
  assert.deepEqual([1, 2, 3].map(n => trickle.maxAliveFor(n)), [8, 14, 20], 'up to 8 alive, plus 6 for each extra player');
  assert.ok(ch1.horde.zones.trickle.interval > ch1.horde.spawnInterval, 'a cleared zone is quieter than the open road');
});

test('chapter 1 layers the zones and holds the ambient horde with a ZoneRamp over the route ramp', () => {
  const director = createDirector(ch1, new Difficulty());
  assert.ok(director instanceof LayeredDirector);
  assert.ok(director.main instanceof AmbientHordeDirector);
  assert.ok(director.parts.some(part => part instanceof EncounterZones));
  assert.ok(director.main.ramp instanceof ZoneRamp);
  assert.ok(director.main.ramp.inner instanceof RouteHordeRamp, 'HordeRamp still sets the strength along the road');
});

test('chapters 2 and 3 and a horde without zones are untouched', () => {
  const noZones = structuredClone(ch1);
  delete noZones.horde.zones;
  const director = createDirector(noZones, new Difficulty());
  assert.equal(director.parts.length, 2);
  assert.ok(director.main.ramp instanceof RouteHordeRamp);
  for (const name of ['ch2', 'ch3']) {
    const level = read(name);
    assert.equal(level.horde?.zones, undefined, name);
    assert.equal(DIRECTOR_CHOICES.find(({ block }) => level[block])?.block === 'ambush', false, name);
  }
});

test('a zone naming a group the level does not have is refused when the director is built', () => {
  const broken = structuredClone(ch1);
  broken.horde.zones.list[0].groups = ['camp', 'nowhere'];
  assert.throws(() => createDirector(broken, new Difficulty()), /names group "nowhere"/);
});

test('a real chapter 1 session: clearing the first zone announces it and thins the random horde', () => {
  const controller = { x: 0, y: 0, z: 8, yaw: 0, pitch: 0 };
  const session = createSession(ch1, { players: [{ id: 'p1', controller }], rng: seeded(9) });
  const cleared = [];
  session.context.events.on(EVENTS.ZONE_CLEARED, detail => cleared.push(detail.zoneId));
  session.start();
  const ctx = session.context;
  ctx.players[0].damageable.maxHealth = ctx.players[0].damageable.health = 1e9;
  const zones = session.director.parts.find(part => part instanceof EncounterZones);
  const ramp = session.director.main.ramp;
  const step = 1 / 30;
  // Before anything is cleared the random horde runs as the level says.
  assert.equal(zones.trickle, null);
  assert.equal(ramp.count(6), ramp.inner.count(6));
  // Walk to 30 m: both groups of the first zone are put out; kill every zombie that comes, as a player would.
  for (let tick = 0; tick < 60 * 30 && cleared.length === 0; tick++) {
    controller.z = Math.max(-30, controller.z - 6 * step);
    session.update(step);
    for (const enemy of ctx.enemies) if (enemy.guard && enemy.damageable.alive && !enemy.guard.awake) enemy.damageable.health = 0;
  }
  assert.deepEqual(cleared, ['camp'], 'the first zone was announced, and only that one');
  assert.equal(zones.current, 0);
  assert.equal(zones.inClearedZone, true);
  assert.ok(ramp.count(6) <= ch1.horde.zones.trickle.maxAlive, 'with one player it is the single-player cap');
  assert.ok(ramp.interval(4) >= ch1.horde.zones.trickle.interval);
  session.dispose();
});

test('a real chapter 1 session: a cleared zone gets a batch of 4 every 6 s and never more than 8 alive for one player', () => {
  const controller = { x: 0, y: 0, z: 8, yaw: 0, pitch: 0 };
  const session = createSession(ch1, { players: [{ id: 'p1', controller }], rng: seeded(9) });
  session.start();
  const ctx = session.context;
  ctx.players[0].damageable.maxHealth = ctx.players[0].damageable.health = 1e9;
  const zones = session.director.parts.find(part => part instanceof EncounterZones);
  const step = 1 / 30;
  for (let tick = 0; tick < 60 * 30 && !zones.inClearedZone; tick++) {
    controller.z = Math.max(-30, controller.z - 6 * step);
    session.update(step);
    for (const enemy of ctx.enemies) if (enemy.guard && enemy.damageable.alive && !enemy.guard.awake) enemy.damageable.health = 0;
  }
  assert.equal(zones.inClearedZone, true);
  // Count what the random horde brings from here on, one tick at a time; nobody shoots it.
  let spawned = 0;
  let biggest = 0;
  let mostAlive = 0;
  let arrivals = 0;
  ctx.events.on(EVENTS.ENEMY_SPAWNED, () => spawned++);
  for (let tick = 0; tick < 30 * 40; tick++) {
    const before = spawned;
    session.update(step);
    biggest = Math.max(biggest, spawned - before);
    if (spawned > before) arrivals++;
    mostAlive = Math.max(mostAlive, ctx.enemies.filter(enemy => enemy.damageable.alive).length);
  }
  assert.ok(biggest >= 3, `a batch arrives together, not one at a time (largest ${biggest})`);
  assert.ok(biggest <= ch1.horde.zones.trickle.batch, `largest batch ${biggest}`);
  assert.ok(mostAlive <= ch1.horde.zones.trickle.maxAlive, `alive ${mostAlive}`);
  assert.ok(arrivals >= 1, 'it keeps coming');
  session.dispose();
});

/** Starts a chapter 1 session with this many players, walks to 30 m killing the sleepers until the first zone is cleared. */
function clearFirstZone(playerCount) {
  const controllers = Array.from({ length: playerCount }, (_, i) => ({ x: i, y: 0, z: 8, yaw: 0, pitch: 0 }));
  const session = createSession(ch1, { players: controllers.map((controller, i) => ({ id: `p${i}`, controller })), rng: seeded(9) });
  session.start();
  const ctx = session.context;
  for (const player of ctx.players) player.damageable.maxHealth = player.damageable.health = 1e9;
  const zones = session.director.parts.find(part => part instanceof EncounterZones);
  const step = 1 / 30;
  for (let tick = 0; tick < 60 * 30 && !zones.inClearedZone; tick++) {
    for (const controller of controllers) controller.z = Math.max(-30, controller.z - 6 * step);
    session.update(step);
    for (const enemy of ctx.enemies) if (enemy.guard && enemy.damageable.alive && !enemy.guard.awake) enemy.damageable.health = 0;
  }
  assert.equal(zones.inClearedZone, true);
  return { session, ctx, zones, step };
}

test('a real chapter 1 session: nothing new spawns for 18 s after a clear, then the first batch comes', () => {
  const { session, ctx, step } = clearFirstZone(1);
  const quiet = ch1.horde.zones.trickle.quietSeconds;
  const spawnedAt = [];
  let elapsed = 0;
  ctx.events.on(EVENTS.ENEMY_SPAWNED, () => spawnedAt.push(elapsed));
  for (; elapsed < quiet + 15; elapsed += step) session.update(step);
  assert.ok(spawnedAt.length >= 1, 'the batches do start');
  assert.ok(spawnedAt[0] >= quiet - 0.2, `first spawn at ${spawnedAt[0].toFixed(1)} s, after the quiet`);
  session.dispose();
});

test('a real chapter 1 session: three players get batches of up to 10 and up to 20 alive', () => {
  const { session, ctx, step } = clearFirstZone(3);
  let spawned = 0;
  let biggest = 0;
  let mostAlive = 0;
  ctx.events.on(EVENTS.ENEMY_SPAWNED, () => spawned++);
  for (let tick = 0; tick < 30 * 60; tick++) {
    const before = spawned;
    session.update(step);
    biggest = Math.max(biggest, spawned - before);
    mostAlive = Math.max(mostAlive, ctx.enemies.filter(enemy => enemy.damageable.alive).length);
  }
  assert.ok(biggest > 4, `a bigger batch than one player gets (largest ${biggest})`);
  assert.ok(biggest <= 10, `largest batch ${biggest}`);
  assert.ok(mostAlive <= 20, `alive ${mostAlive}`);
  session.dispose();
});
