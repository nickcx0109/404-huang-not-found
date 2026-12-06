import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GuardPost } from '../web/js/enemies/GuardPost.js';
import { AmbushSettings, AMBUSH_MAX_GROUP_SIZE } from '../web/js/game/horde/AmbushSettings.js';
import { AmbushGroup, AMBUSH_STATES } from '../web/js/game/horde/AmbushGroup.js';
import { AmbushDirector } from '../web/js/game/AmbushDirector.js';
import { AmbientHordeDirector } from '../web/js/game/AmbientHordeDirector.js';
import { LayeredDirector } from '../web/js/game/LayeredDirector.js';
import { WaveDirector } from '../web/js/game/WaveDirector.js';
import { TimedWaveDirector } from '../web/js/game/TimedWaveDirector.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { DIRECTOR_CHOICES, createDirector } from '../web/js/game/directors.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { createSession } from '../web/js/game/createSession.js';
import { LevelData } from '../web/js/LevelData.js';
import { HordeLod } from '../web/js/game/horde/HordeLod.js';

const ch1 = JSON.parse(readFileSync(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));
const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const ch3 = JSON.parse(readFileSync(new URL('../web/levels/ch3.json', import.meta.url), 'utf8'));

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

const HORDE = Object.freeze({
  maxAlive: 6, perExtraPlayer: 2, spawnInterval: 4, minDistance: 18, maxDistance: 50, reclaimDistance: 60,
  fogDistance: 38, viewHalfAngle: 70, maxPathRatio: 2.2, lookAhead: 25, maxAwake: 40,
  directions: { front: 0.6, sides: 0.4, back: 0 }, arcs: { front: 90, back: 180 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
  route: [[0, 8], [0, -100]],
});
const AMBUSH = Object.freeze({
  spawnDistance: 46, wakeDistance: 18, patience: 12, perExtraPlayer: 0.5,
  groups: [
    { id: 'near', at: [0, -50], radius: 4, count: 4, types: { walker: 1 } },
    { id: 'far', at: [0, -90], radius: 4, count: 3, types: { runner: 1 } },
  ],
});

function player(id, x, z, yaw = 0) {
  return { id, controller: { x, y: 0, z, yaw }, position: { x, y: 0, z }, damageable: { alive: true }, downed: false };
}

function field(players) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -50, maxX: 50, minZ: -200, maxZ: 50 };
  const ctx = new GameContext({ collision, pathFinder: new PathFinder(collision), events: new EventBus(),
    level: { spawns: { zombies: [] }, markers: [] }, rng: seeded(3) });
  ctx.players.push(...players);
  return ctx;
}

function enemyAt(x, z, { health = 10, maxHealth = 10 } = {}) {
  return { active: true, damageable: { alive: health > 0, health, maxHealth }, position: { x, y: 0, z } };
}

/** Starts a director and collects everything it puts out, stepping `seconds` of game time. */
function collect(director, ctx, seconds = 0, { alive = [] } = {}) {
  director.start(1, ctx);
  const out = [];
  const result = {};
  for (let step = 0; step <= seconds * 30; step++) {
    director.update(step === 0 ? 0 : 1 / 30, ctx);
    while (director.nextSpawn(ctx, result)) {
      out.push({ type: result.type, x: result.x, z: result.z, guard: result.guard ?? null });
      result.guard = null;
      ctx.enemies.push(enemyAt(result.x, result.z));
    }
  }
  return out;
}

test('AmbushSettings validates the block and names the field that is wrong', () => {
  const settings = new AmbushSettings(AMBUSH);
  assert.equal(settings.groups.length, 2);
  assert.equal(settings.groups[0].wakeDistance, 18, 'a group takes the block default');
  assert.equal(settings.groups[0].types.walker, 1);
  assert.equal(settings.groups[0].types.runner, 0);
  assert.throws(() => { settings.groups.push(1); }, TypeError, 'frozen');
  const bad = (change, pattern) => assert.throws(() => new AmbushSettings({ ...AMBUSH, ...change }), pattern);
  bad({ spawnDistance: 0 }, /spawnDistance/);
  bad({ wakeDistance: 50 }, /wakeDistance/);
  bad({ patience: -1 }, /patience/);
  bad({ perExtraPlayer: -1 }, /perExtraPlayer/);
  bad({ groups: [] }, /groups/);
  bad({ groups: [{ ...AMBUSH.groups[0], count: 0 }] }, /count/);
  bad({ groups: [{ ...AMBUSH.groups[0], count: AMBUSH_MAX_GROUP_SIZE + 1 }] }, /count/);
  bad({ groups: [{ ...AMBUSH.groups[0], radius: 0 }] }, /radius/);
  bad({ groups: [{ ...AMBUSH.groups[0], id: '' }] }, /id/);
  bad({ groups: [{ ...AMBUSH.groups[0], at: undefined }] }, /marker or at/);
  bad({ groups: [{ ...AMBUSH.groups[0], at: [1] }] }, /at/);
  bad({ groups: [{ ...AMBUSH.groups[0], types: { ghoul: 1 } }] }, /unknown enemy type/);
  bad({ groups: [{ ...AMBUSH.groups[0], types: { walker: 0 } }] }, /positive weight/);
  bad({ groups: [AMBUSH.groups[0], AMBUSH.groups[0]] }, /used twice/);
  assert.throws(() => new AmbushSettings(null), TypeError);
  assert.throws(() => new AmbushSettings(AMBUSH, { countScale: 0 }), RangeError);
});

test('a group can stand at a marker of the level, and its count grows with players and difficulty', () => {
  const markers = [{ id: 'cabin', x: 47, z: -104 }];
  const settings = new AmbushSettings({ ...AMBUSH, groups: [{ id: 'g', marker: 'cabin', radius: 3, count: 6 }] }, { markers });
  assert.deepEqual([settings.groups[0].x, settings.groups[0].z], [47, -104]);
  assert.throws(() => new AmbushSettings({ ...AMBUSH, groups: [{ id: 'g', marker: 'nope', radius: 3, count: 6 }] }, { markers }), /marker/);
  assert.equal(settings.countFor(settings.groups[0], 1), 6);
  assert.equal(settings.countFor(settings.groups[0], 3), 12, 'half as many again per extra player');
  const harder = new AmbushSettings({ ...AMBUSH, groups: [{ id: 'g', at: [0, 0], radius: 3, count: 6 }] }, { countScale: 1.5 });
  assert.equal(harder.countFor(harder.groups[0], 1), 9);
  assert.equal(settings.totalFor(1), 6);
});

test('an AmbushGroup waits, places, and once finished never places again', () => {
  const spec = new AmbushSettings(AMBUSH).groups[0];
  const group = new AmbushGroup(spec);
  assert.equal(group.state, AMBUSH_STATES.WAITING);
  group.begin(2, 10);
  assert.equal(group.state, AMBUSH_STATES.PLACING);
  assert.ok(group.post instanceof GuardPost);
  assert.equal(group.post.wakeDistance, 18);
  group.place();
  assert.equal(group.pending, 1);
  group.finish();
  assert.equal(group.state, AMBUSH_STATES.DONE);
  assert.equal(group.dropped, 1);
  group.begin(5, 99);
  assert.equal(group.state, AMBUSH_STATES.DONE, 'done is final');
  assert.equal(group.pending, 0);
});

test('an AmbushDirector puts a group out only when a player comes within spawnDistance, standing guard', () => {
  const ctx = field([player('p1', 0, 0)]);
  const director = new AmbushDirector(AMBUSH, HORDE);
  assert.equal(director.openEnded, true);
  assert.deepEqual(collect(director, ctx, 1), [], 'nothing 50 m away');
  ctx.players[0].controller.z = -10;
  ctx.players[0].position.z = -10;
  const spawned = collect(director, ctx, 1);
  assert.equal(spawned.length, 4, 'the near group, in full, and not the far one');
  assert.ok(spawned.every(zombie => zombie.type === 'walker'));
  assert.ok(spawned.every(zombie => Math.hypot(zombie.x - 0, zombie.z + 50) <= 4 + 1e-9), 'within its radius');
  assert.equal(new Set(spawned.map(zombie => zombie.guard)).size, 1, 'one shared post');
  assert.ok(spawned[0].guard instanceof GuardPost);
  assert.equal(director.placed, 4);
});

test('a group is put out once: after its zombies are killed the stretch stays empty', () => {
  const ctx = field([player('p1', 0, -10)]);
  const director = new AmbushDirector(AMBUSH, HORDE);
  assert.equal(collect(director, ctx, 1).length, 4);
  ctx.enemies.length = 0; // all killed
  director.update(30, ctx);
  assert.equal(director.nextSpawn(ctx, {}), false);
  assert.equal(director.groups[0].state, AMBUSH_STATES.DONE);
});

test('the groups never put a zombie where a player can see it, nor within minDistance, nor behind every player', () => {
  const ctx = field([player('p1', 0, -34, 0)]);
  const director = new AmbushDirector(AMBUSH, HORDE);
  const out = collect(director, ctx, 13);
  // 16 m from the group looking straight at it: every spot is inside minDistance 18 or in plain view
  assert.equal(out.length, 0);
  assert.equal(director.groups[0].dropped, 4, 'dropped after patience, not put out in view');
  const behind = field([player('p1', 0, -80, 0)]);
  const late = new AmbushDirector({ ...AMBUSH, groups: [{ id: 'passed', at: [0, -50], radius: 4, count: 3 }] }, HORDE);
  assert.equal(collect(late, behind, 5).length, 0, 'the group the player ran past is not put out at their back');
});

test('the groups stay within the awake cap, and groups are dropped after patience when it stays full', () => {
  const ctx = field([player('p1', 0, -10)]);
  const director = new AmbushDirector(AMBUSH, { ...HORDE, maxAwake: 6, maxAlive: 6 });
  for (let index = 0; index < 6; index++) ctx.enemies.push(enemyAt(30 + index, 0));
  assert.equal(collect(director, ctx, 2).length, 0, 'the field is full');
  ctx.enemies.length = 0;
  director.update(0.1, ctx);
  const result = {};
  assert.equal(director.nextSpawn(ctx, result), true, 'room again');
});

test('AmbushDirector refuses a spawnDistance inside the fog or past the reclaim distance', () => {
  assert.throws(() => new AmbushDirector({ ...AMBUSH, spawnDistance: 30 }, HORDE), /fogDistance/);
  assert.throws(() => new AmbushDirector({ ...AMBUSH, spawnDistance: 60, wakeDistance: 20 }, HORDE), /reclaimDistance/);
  assert.throws(() => new AmbushDirector(AMBUSH, { ...HORDE, fogDistance: 50 }), /fogDistance/);
});

test('a LayeredDirector asks its parts in order, counts what each put out and hands back strays from any', () => {
  class Script extends WaveDirector {
    constructor(spawns, stray = null) { super(); this.spawns = spawns; this.stray = stray; this.started = 0; this.updated = 0; this.settings = { name: 'script' }; }
    start() { this.started++; }
    update() { this.updated++; }
    nextSpawn(ctx, result) { if (!this.spawns.length) return false; Object.assign(result, this.spawns.shift()); return true; }
    nextReclaim() { return this.stray; }
  }
  const first = new Script([{ type: 'walker' }]);
  const second = new Script([{ type: 'runner' }, { type: 'tank' }], 'stray');
  const layered = new LayeredDirector([first, second], { main: second });
  assert.equal(layered.settings, second.settings);
  assert.equal(layered.openEnded, false);
  layered.start(1, {});
  layered.update(0.1, {});
  assert.deepEqual([first.started, second.started, first.updated, second.updated], [1, 1, 1, 1]);
  const result = {};
  const order = [];
  while (layered.nextSpawn({}, result)) order.push(result.type);
  assert.deepEqual(order, ['walker', 'runner', 'tank']);
  assert.deepEqual(layered.spawned, [1, 2]);
  assert.equal(layered.nextReclaim({}), 'stray');
  assert.throws(() => new LayeredDirector([]), TypeError);
  assert.throws(() => new LayeredDirector([{}]), TypeError);
  assert.throws(() => new LayeredDirector([first], { main: second }), RangeError);
  assert.equal(new LayeredDirector([new AmbushDirector(AMBUSH, HORDE)]).openEnded, true);
});

test('the director table builds the layered chapter 1 from an ambush block, and leaves other levels alone', () => {
  assert.equal(DIRECTOR_CHOICES[0].block, 'ambush');
  const director = createDirector(new LevelData(ch1), new Difficulty({ count: 10 }));
  assert.ok(director instanceof LayeredDirector);
  assert.ok(director.parts[0] instanceof AmbushDirector);
  assert.ok(director.main instanceof AmbientHordeDirector);
  assert.equal(director.settings, director.main.settings);
  assert.ok(director.settings instanceof HordeSettings);
  assert.ok(createDirector({ horde: HORDE }, new Difficulty()) instanceof AmbientHordeDirector, 'no ambush block: the ambient horde alone');
  assert.ok(createDirector(new LevelData(ch2), new Difficulty()).constructor.name === 'StreamDirector');
  // Chapter 3 streams too since G53; a level with no block at all still gets the wave table.
  assert.ok(createDirector(new LevelData(ch3), new Difficulty()).constructor.name === 'StreamDirector');
  const { stream, ...noBlock } = ch3;
  assert.ok(createDirector(new LevelData(noBlock), new Difficulty()) instanceof TimedWaveDirector);
  assert.equal(new LevelData(ch2).ambush, null);
  assert.equal(new LevelData(ch3).ambush, null);
  const noHorde = new LevelData({ ...ch1, horde: undefined });
  assert.equal(noHorde.ambush, null, 'an ambush block needs a horde block');
  assert.ok(noHorde.warnings.some(text => text.startsWith('ambush')));
});

test('chapter 1: about 80% of its zombies are fixed, the ambient horde is only a trickle, and no front top-up', () => {
  const level = new LevelData(ch1);
  const horde = new HordeSettings(level.horde);
  assert.equal(horde.front, null, 'the road ahead is no longer topped up');
  assert.ok(horde.rest, 'zombies left behind still rest');
  assert.ok(horde.maxAlive <= 8 && horde.spawnInterval >= 3, 'a thin trickle');
  const ambush = new AmbushSettings(level.ambush, { markers: level.markers });
  assert.ok(ambush.groups.length >= 6);
  const route = horde.route;
  for (const group of ambush.groups) {
    assert.ok(group.x >= level.bounds.x - level.bounds.w / 2 && group.x <= level.bounds.x + level.bounds.w / 2, group.id + ' on the map');
    assert.ok(route.some((point, index) => index > 0 && distanceToSegment(group, route[index - 1], point) < 8), group.id + ' on the road');
  }
  assert.ok(ambush.spawnDistance > horde.fogDistance && ambush.spawnDistance < horde.reclaimDistance);
  // A full run of about 150 s of the ambient trickle is about 16 zombies at the late-road rate of one per spawnInterval.
  const fixed = ambush.totalFor(1);
  const trickle = 150 / horde.spawnInterval * 0.5;
  assert.ok(fixed / (fixed + trickle) > 0.75 && fixed / (fixed + trickle) < 0.9, `fixed share ${(fixed / (fixed + trickle)).toFixed(2)}`);
});

function distanceToSegment(point, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(point.x - (a[0] + dx * t), point.z - (a[1] + dz * t));
}

test('a real chapter 1 session: groups stand still until the player comes close, then chase, and stay cleared', () => {
  const controller = { x: 0, y: 0, z: 8, yaw: 0, pitch: 0 };
  const session = createSession(ch1, { players: [{ id: 'p1', controller }], rng: seeded(9) });
  assert.ok(session.lod instanceof HordeLod);
  session.start();
  const ctx = session.context;
  const player0 = ctx.players[0];
  player0.damageable.maxHealth = player0.damageable.health = 1e9;
  const guarded = () => ctx.enemies.filter(enemy => enemy.guard && !enemy.guard.awake && enemy.damageable.alive);
  const step = 1 / 30;
  // Walk down the road to 42 m before the first group; it is put out beyond the fog, standing.
  for (let tick = 0; tick < 6 * 30; tick++) {
    controller.z = Math.max(-6, controller.z - 6 * step);
    session.update(step);
  }
  const standing = guarded();
  assert.ok(standing.length >= 4, 'the camp group stands on the road ahead: ' + standing.length);
  assert.ok(standing.every(enemy => Math.hypot(enemy.position.x, enemy.position.z + 46) <= 6.01));
  const before = standing.map(enemy => [enemy.position.x, enemy.position.z]);
  for (let tick = 0; tick < 30; tick++) session.update(step);
  assert.deepEqual(standing.map(enemy => [enemy.position.x, enemy.position.z]), before, 'they have not moved');
  // Now walk into them: they wake together and come.
  for (let tick = 0; tick < 6 * 30; tick++) {
    controller.z = Math.max(-26, controller.z - 6 * step);
    session.update(step);
  }
  assert.equal(guarded().filter(enemy => enemy.position.z > -55).length, 0, 'every post of the camp group woke');
  assert.ok(standing.some(enemy => Math.hypot(enemy.position.x - 0, enemy.position.z + 46) > 6.5 || !enemy.damageable.alive), 'and they moved');
  // Kill everything near, wait a while: the camp group does not come back.
  const camp = session.director.parts[0].groups.find(group => group.id === 'camp');
  assert.equal(camp.state, AMBUSH_STATES.DONE);
  const placedBefore = camp.placed;
  for (const enemy of [...ctx.enemies]) enemy.damageable.health = 0;
  for (let tick = 0; tick < 20 * 30; tick++) session.update(step);
  assert.equal(camp.placed, placedBefore, 'a cleared group does not respawn');
  session.dispose();
});
