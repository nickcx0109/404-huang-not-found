#!/usr/bin/env node
// Server-side cost of a crowd: builds a chapter-1 session with N zombies chasing three players and
// times every simulation step, split into what the step spends on (zombie brains, path searches, crowd
// separation). No browser, no rendering: this is the same code the online server runs 30 times a second.
//
//   node tools/perf/horde.mjs --zombies 40 --players 3 --seconds 20
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createSession } from '../../web/js/game/createSession.js';
import { WaveDirector } from '../../web/js/game/WaveDirector.js';

const { values } = parseArgs({
  options: {
    level: { type: 'string', default: 'ch1' },
    zombies: { type: 'string', default: '40' },
    players: { type: 'string', default: '1' },
    seconds: { type: 'string', default: '20' },
    pace: { type: 'string', default: '4.5' },
    budget: { type: 'string', default: '0' }, // path searches per step; 0 leaves the session's own limit
  },
});
const zombies = Number(values.zombies);
const playerCount = Number(values.players);
const seconds = Number(values.seconds);
const pace = Number(values.pace);
const STEP = 1 / 30;

/** A director that never spawns: the bench places the crowd itself so every run starts the same. */
class IdleDirector extends WaveDirector {
  get openEnded() { return true; }
  start() {}
  nextSpawn() { return false; }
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

const level = JSON.parse(readFileSync(new URL(`../../web/levels/${values.level}.json`, import.meta.url), 'utf8'));
const spawn = level.spawns.players[0];
const players = Array.from({ length: playerCount }, (_, index) => ({
  id: 'p' + (index + 1), controller: { x: spawn.x + index * 1.2, y: 0, z: spawn.z, yaw: 0 },
}));
const rng = seeded(11);
const session = createSession(level, { players, rng });
session.director = new IdleDirector();
const ctx = session.context;
if (Number(values.budget) > 0) ctx.pathBudget.perStep = Number(values.budget);
for (const player of ctx.players) player.damageable.maxHealth = player.damageable.health = 1e9;

const types = ['walker', 'walker', 'walker', 'runner', 'runner', 'tank', 'exploder'];
for (let placed = 0, guard = 0; placed < zombies && guard < zombies * 400; guard++) {
  const anchor = players[Math.floor(rng() * players.length)].controller;
  const angle = rng() * Math.PI * 2;
  const distance = 8 + rng() * 27;
  const x = anchor.x + Math.sin(angle) * distance;
  const z = anchor.z - Math.cos(angle) * distance;
  const b = ctx.collision.bounds;
  if (x < b.minX + 1 || x > b.maxX - 1 || z < b.minZ + 1 || z > b.maxZ - 1 || ctx.collision.hit(x, z, 0.4, 0, 1.8)) continue;
  ctx.enemies.push(session.factory.create(types[placed % types.length], { x, z }));
  placed++;
}

// Time the parts of a step from outside; nothing in the game is changed.
const spent = { paths: 0, pathCalls: 0, separation: 0 };
const findPath = ctx.pathFinder.findPathInto.bind(ctx.pathFinder);
ctx.pathFinder.findPathInto = (...args) => {
  const t = performance.now();
  const found = findPath(...args);
  spent.paths += performance.now() - t;
  spent.pathCalls++;
  return found;
};
if (session.separation) {
  const apply = session.separation.apply.bind(session.separation);
  session.separation.apply = c => {
    const t = performance.now();
    apply(c);
    spent.separation += performance.now() - t;
  };
}

session.start();
session.update(STEP);
const route = level.horde?.route ?? [[spawn.x, spawn.z], [spawn.x, spawn.z - 100]];
const times = [];
let alive = 0;
for (let step = 0, travelled = 0; step * STEP < seconds; step++) {
  // Walk the players along the chapter's route so the crowd has to follow.
  travelled += pace * STEP;
  let left = travelled;
  let at = route[0];
  for (let leg = 1; leg < route.length; leg++) {
    const length = Math.hypot(route[leg][0] - route[leg - 1][0], route[leg][1] - route[leg - 1][1]);
    if (left <= length) {
      const f = left / length;
      at = [route[leg - 1][0] + (route[leg][0] - route[leg - 1][0]) * f, route[leg - 1][1] + (route[leg][1] - route[leg - 1][1]) * f];
      break;
    }
    left -= length;
    at = route[leg];
  }
  players.forEach((player, index) => { player.controller.x = at[0] + index * 1.2; player.controller.z = at[1]; });
  const t = performance.now();
  session.update(STEP);
  times.push(performance.now() - t);
  alive = ctx.enemies.length;
}
times.sort((a, b) => a - b);
const at = q => times[Math.min(times.length - 1, Math.floor(times.length * q))];
const mean = times.reduce((sum, value) => sum + value, 0) / times.length;
const steps = times.length;
console.log(JSON.stringify({
  level: values.level, players: playerCount, zombiesAtStart: zombies, zombiesAtEnd: alive, steps,
  stepMs: { mean: +mean.toFixed(3), p95: +at(0.95).toFixed(3), p99: +at(0.99).toFixed(3), max: +times[steps - 1].toFixed(3) },
  perStepMs: { paths: +(spent.paths / steps).toFixed(3), separation: +(spent.separation / steps).toFixed(3),
    other: +(mean - spent.paths / steps - spent.separation / steps).toFixed(3) },
  pathSearchesPerSecond: +(spent.pathCalls / (steps * STEP)).toFixed(1),
  serverBudgetShare: `${(mean / (STEP * 1000) * 100).toFixed(1)}% of the ${(STEP * 1000).toFixed(1)} ms step`,
}, null, 2));
