import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';

// Chapter 1 as it was before the `sight` and `woods` blocks: a horde without them must spawn, rest and wake
// exactly as the original code did. The fingerprint below was taken from that code (commit 82eb5d3), and taken
// again when Exploders got a fuse (G39): from the first lit fuse on, the zombies' fates and so the later spawns differ.
const ch1 = JSON.parse(readFileSync(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));
const ORIGINAL_HORDE = {
  maxAlive: 26, perExtraPlayer: 4, spawnInterval: 0.8, minDistance: 18, maxDistance: 35, reclaimDistance: 60,
  fogDistance: 28, viewHalfAngle: 55, maxPathRatio: 2.2, lookAhead: 25, maxAwake: 40, pathSearchesPerStep: 3,
  directions: { front: 0.45, sides: 0.35, back: 0.2 }, arcs: { front: 90, back: 90 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
  front: { target: 12, minDistance: 15, maxDistance: 35, halfAngle: 45, interval: 1.5 },
  rest: { sleepDistance: 30, wakeDistance: 24, aheadAngle: 75, maxDormant: 120, drift: 1, interval: 0.25, wakePerCheck: 3 },
  route: [[0, 8], [0, -100], [90, -100], [90, -194]],
  ramp: { points: [{ at: 0, strength: 0.35, types: { runner: 0.3 } }, { at: 0.2, strength: 0.35, types: { runner: 0.3 } }, { at: 0.6, strength: 1 }] },
};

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

/** Runs down the first leg and back, turning round now and then; returns every appearance as one string. */
function fingerprint() {
  const controller = { x: 0, y: 0, z: 8, yaw: 0, pitch: 0 };
  const session = createSession({ ...ch1, ambush: undefined, horde: ORIGINAL_HORDE }, { players: [{ id: 'p1', controller }], rng: seeded(71) });
  session.start();
  const player = session.context.players[0];
  player.damageable.maxHealth = player.damageable.health = 1e6;
  const seen = new Set();
  const lines = [];
  const route = ORIGINAL_HORDE.route;
  const at = (metres) => { // a point `metres` along the route, and the yaw that looks along it
    for (let index = 1; index < route.length; index++) {
      const [x1, z1] = route[index - 1];
      const [x2, z2] = route[index];
      const length = Math.hypot(x2 - x1, z2 - z1);
      if (metres <= length || index === route.length - 1) {
        const s = Math.min(metres, length) / length;
        return { x: x1 + (x2 - x1) * s, z: z1 + (z2 - z1) * s, yaw: Math.atan2(-(x2 - x1), -(z2 - z1)) };
      }
      metres -= length;
    }
  };
  for (let tick = 0; tick < 30 * 80; tick++) {
    const t = tick / 30;
    // 36 s running down the road, 15 s running back the way they came, then standing still.
    const metres = t < 36 ? t * 8 : t < 51 ? 288 - (t - 36) * 8 : 168;
    const point = at(metres);
    controller.x = point.x;
    controller.z = point.z;
    controller.yaw = point.yaw + (Math.floor(t / 3) % 3 === 2 ? Math.PI : 0) + (t >= 36 && t < 51 ? Math.PI : 0);
    session.update(1 / 30);
    for (const enemy of session.context.enemies) {
      if (!enemy.active || seen.has(enemy.id)) continue;
      seen.add(enemy.id);
      lines.push(`${tick}:${enemy.type}:${enemy.position.x.toFixed(4)}:${enemy.position.z.toFixed(4)}`);
    }
  }
  const stats = session.lod.stats;
  session.dispose();
  return { count: lines.length, rested: stats.rested, woken: stats.woken, head: lines.slice(0, 3).join(' '), tail: lines.slice(-2).join(' ') };
}

test('a horde without sight or woods blocks spawns, rests and wakes exactly as before', () => {
  assert.deepEqual(fingerprint(), PINNED);
});

const PINNED = {
  count: 53,
  head: '0:walker:-6.7781:-19.6702 137:walker:3.2016:-57.8919 266:walker:12.0170:-91.8610',
  rested: 8,
  tail: '2316:runner:87.9663:-95.7999 2361:runner:92.0301:-97.3414',
  woken: 8,
};
