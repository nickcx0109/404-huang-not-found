import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../web/js/game/createSession.js';
import { HordeSettings } from '../web/js/game/horde/HordeSettings.js';
import { createGuide } from '../web/js/game/horde/ForwardGuide.js';
import { zombieAppearance } from '../web/js/play/zombieMotion.js';

// Chapter 1's horde as the players meet it: zombies come out of the woods in front and to the sides,
// never from behind, and nobody ever sees one appear (a new one, a front top-up or a resting one waking).
const load = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const ch1 = load('../web/levels/ch1.json');
const palette = load('../art/style/chapters/ch1.json');

const DEGREES = Math.PI / 180;
const VERTICAL_FOV = 70; // App.js CONFIG.fov
const WIDEST = 21 / 9; // the widest screen the horde allows for
/** Where FogExp2 leaves less than 1 % of a colour; Atmosphere puts the camera's far plane here. */
const FAR = Math.sqrt(Math.log(100)) / palette.fog.density;
const HALF_UP = VERTICAL_FOV / 2 * DEGREES;
const HALF_ACROSS = Math.atan(Math.tan(HALF_UP) * WIDEST);
const SIDES = Array.from({ length: 21 }, (_, index) => -0.5 + index * 0.05);
const HEIGHTS = [0.05, 0.5, 0.9, 1.35, 1.85];
/** ZombieMeshes on a 1.8 m zombie of width and stature 1: the outer side of a hand, and the top of the head. */
const HAND_REACH = 0.304 + 0.113 / 2;
const HEAD_TOP = 1.713 + 0.09 / 2;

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

/**
 * An independent answer to "does this camera show a zombie standing at (x, z)": the real field of view on a
 * 21:9 screen, the far plane where the fog has swallowed everything, and only what a player can see in the way
 * (visible boxes and tree trunks). The whole body of the widest zombie, a tank with its arms out to about
 * 0.5 m either side and its head up to 1.85 m, sampled every 5 cm across and five times up.
 */
function cameraShows(level, boxes, controller, x, z) {
  const eye = { x: controller.x, y: (controller.y ?? 0) + 1.7, z: controller.z };
  const yaw = controller.yaw;
  const pitch = controller.pitch ?? 0;
  const forward = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
  const up = { x: Math.sin(yaw) * Math.sin(pitch), y: Math.cos(pitch), z: Math.cos(yaw) * Math.sin(pitch) };
  const flat = Math.hypot(x - eye.x, z - eye.z) || 1;
  for (const side of SIDES) {
    for (const height of HEIGHTS) {
      const point = { x: x - (z - eye.z) / flat * side, y: (controller.y ?? 0) + height, z: z + (x - eye.x) / flat * side };
      const v = { x: point.x - eye.x, y: point.y - eye.y, z: point.z - eye.z };
      const depth = v.x * forward.x + v.y * forward.y + v.z * forward.z;
      if (depth <= 0.1 || depth >= FAR) continue;
      if (Math.abs(v.x * right.x + v.z * right.z) > depth * Math.tan(HALF_ACROSS)) continue;
      if (Math.abs(v.x * up.x + v.y * up.y + v.z * up.z) > depth * Math.tan(HALF_UP)) continue;
      if (behindTrunk(level, eye, point) || behindBox(boxes, eye, v)) continue;
      return true;
    }
  }
  return false;
}

function behindTrunk(level, eye, point) {
  const dx = point.x - eye.x;
  const dz = point.z - eye.z;
  const lengthSq = dx * dx + dz * dz;
  for (const prop of level.props) {
    if (prop.name !== 'tree' || !prop.size) continue;
    const radius = Math.min(prop.size.w, prop.size.d) / 2 * (prop.scale ?? 1) * 0.8;
    const t = Math.min(1, Math.max(0, ((prop.x - eye.x) * dx + (prop.z - eye.z) * dz) / lengthSq));
    if (Math.hypot(eye.x + dx * t - prop.x, eye.z + dz * t - prop.z) < radius) return true;
  }
  return false;
}

function behindBox(boxes, eye, v) {
  const length = Math.hypot(v.x, v.y, v.z);
  const direction = { x: v.x / length, y: v.y / length, z: v.z / length };
  return boxes.some(box => box.rayDistance(eye, direction, length) < length);
}

/** A point `metres` along the route and the yaw that looks along it. */
function along(route, metres) {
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
}

/**
 * How far along the route the players are at `t` seconds, and whether they are going back: run ahead, run back
 * 80 m past the ones left resting, hold, then up and down the middle of the route (never as far as the car).
 */
function walk(t) {
  if (t < 20) return { metres: t * 7, back: false };
  if (t < 30) return { metres: 140 - (t - 20) * 8, back: true };
  if (t < 36) return { metres: 60, back: false };
  const lap = ((t - 36) * 6) % 380;
  return lap < 190 ? { metres: 60 + lap, back: false } : { metres: 250 - (lap - 190), back: true };
}

/**
 * Sprint up the road for 36 s without stopping to shoot, leaving the slower ones behind to rest, then walk all
 * the way back through them, shooting again.
 */
function sprintAndReturn(t) {
  return t < 36 ? { metres: t * 7, back: false, holdFire: true } : { metres: Math.max(0, 252 - (t - 36) * 4.5), back: true };
}

/**
 * Plays chapter 1 with `count` players walking the route a few metres apart, stopping, running back and looking
 * round (to the sides, down, and over their shoulder), shooting every zombie that comes within 9 m (so the
 * director keeps placing new ones), and checks every zombie that appears against every camera.
 */
function play({ count, seed, seconds = 120, path = walk }) {
  const controllers = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 8, yaw: 0, pitch: 0 }));
  const session = createSession(ch1, {
    players: controllers.map((controller, index) => ({ id: 'p' + (index + 1), controller })), rng: seeded(seed),
  });
  session.start();
  const ctx = session.context;
  for (const player of ctx.players) player.damageable.maxHealth = player.damageable.health = 1e9;
  const boxes = ctx.collision.boxes.filter(box => box.climbable);
  const route = ch1.horde.route;
  const guide = createGuide(session.director.settings);
  const glances = [0, 0, 80, 0, -80, 0, 180, 0, 50, -120, 0];
  const known = new Set();
  // Which zombies were woken rather than placed by the director: HordeLod pushes them in wakeNear.
  const woken = new Set();
  const wake = session.lod.wakeNear.bind(session.lod);
  session.lod.wakeNear = (...args) => {
    const before = ctx.enemies.length;
    wake(...args);
    for (let index = before; index < ctx.enemies.length; index++) woken.add(ctx.enemies[index].id);
  };
  const report = { spawned: 0, woken: 0, shot: 0, seen: [], behind: [], behindSome: 0 };
  for (let tick = 0; tick < seconds * 30; tick++) {
    const t = tick / 30;
    const { metres, back, holdFire = false } = path(t);
    controllers.forEach((controller, index) => {
      const point = along(route, Math.max(0, metres - index * 4));
      controller.x = point.x + (index - 1) * 1.5;
      controller.z = point.z;
      const glance = glances[(Math.floor(t / 1.7) + index * 3) % glances.length] * DEGREES;
      controller.yaw = point.yaw + glance + (back ? Math.PI : 0);
      controller.pitch = Math.sin(t * 0.7 + index) * 0.35;
    });
    session.update(1 / 30);
    if (tick % 15 === 0 && !holdFire) { // the players shoot what they see coming within 9 m; the ones chasing behind them live on
      for (const enemy of [...ctx.enemies]) {
        if (enemy.active && controllers.some(c => Math.hypot(c.x - enemy.position.x, c.z - enemy.position.z) < 9 &&
            cameraShows(ctx.level, boxes, c, enemy.position.x, enemy.position.z))) {
          session.despawn(enemy);
          report.shot++;
        }
      }
    }
    for (const enemy of ctx.enemies) {
      if (!enemy.active || known.has(enemy.id)) continue;
      known.add(enemy.id);
      const { x, z } = enemy.position;
      if (woken.has(enemy.id)) report.woken++;
      else report.spawned++;
      for (const controller of controllers) {
        if (cameraShows(ctx.level, boxes, controller, x, z)) {
          report.seen.push(`${t.toFixed(2)}s ${enemy.type} at ${x.toFixed(1)},${z.toFixed(1)} seen by ${controller.x.toFixed(1)},${controller.z.toFixed(1)}`);
        }
      }
      // Never from behind: every spawn is ahead of, or beside, the player it was placed round, so never behind
      // all of them. (With players spread along the road, one ahead of the last player can be behind the first.)
      if (woken.has(enemy.id)) continue;
      const behind = controllers.filter(c => {
        const ahead = guide.forward(c.x, c.z, c.yaw, { x: 0, z: 0 });
        return ((x - c.x) * ahead.x + (z - c.z) * ahead.z) / Math.hypot(x - c.x, z - c.z) < -1e-6;
      }).length;
      if (behind === controllers.length) report.behind.push(`${t.toFixed(2)}s at ${x.toFixed(1)},${z.toFixed(1)}`);
      else if (behind > 0) report.behindSome++;
    }
  }
  report.rested = session.lod.stats.rested;
  report.dormant = session.lod.dormant.size;
  session.dispose();
  return report;
}

test('chapter 1 asks for at least as much as the camera really shows', () => {
  const settings = new HordeSettings(ch1.horde);
  assert.ok(FAR > 36 && FAR < 38, 'the far plane is about 37 m: ' + FAR);
  assert.ok(settings.fogDistance >= FAR, `fogDistance ${settings.fogDistance} covers the far plane ${FAR.toFixed(1)}`);
  assert.ok(settings.viewHalfAngle >= HALF_ACROSS / DEGREES, `viewHalfAngle ${settings.viewHalfAngle} covers a 21:9 screen (${(HALF_ACROSS / DEGREES).toFixed(1)})`);
  assert.ok(settings.sight.verticalHalfAngle >= VERTICAL_FOV / 2);
  assert.ok(settings.rest.sleepDistance >= FAR, 'nobody sees a zombie go to rest');
  assert.equal(settings.directions.back, 0, 'nothing comes from behind');
  assert.ok(settings.woods.outer < 8.75, 'spawns stay inside the invisible walls at the side of the road');
  // Nothing in chapter 1 hides a zombie but the edge of the screen and the fog. Its trees are grown by
  // ForestProps (they bend, lean up to 14 degrees and leave some props out) and its colliders are boxes round
  // see-through wrecks, so in the browser a zombie "behind" a trunk or a wreck a few metres away still showed.
  assert.deepEqual(settings.sight.cover, [], 'trunks hide nothing');
  assert.equal(settings.sight.boxCover, false, 'boxes hide nothing');
  for (const type of ['walker', 'runner', 'tank', 'exploder']) {
    const look = zombieAppearance(type);
    assert.ok(settings.sight.halfWidth >= HAND_REACH * look.width, `${type}: hand to hand within the sight's width`);
    assert.ok(Math.max(...settings.sight.heights) >= HEAD_TOP * look.stature, `${type}: the top of the head is sampled`);
    assert.ok(SIDES.at(-1) >= HAND_REACH * look.width && HEIGHTS.at(-1) >= HEAD_TOP * look.stature, `${type}: the check below covers it too`);
  }
});

test('the independent camera check is not blind: it sees what is in front and nothing behind or past the fog', () => {
  const session = createSession(ch1, { players: [{ id: 'p1', controller: { x: 0, z: -58 } }] });
  const boxes = session.context.collision.boxes.filter(box => box.climbable);
  const level = session.context.level;
  const looking = { x: 0, y: 0, z: -58, yaw: 0, pitch: 0 };
  assert.equal(cameraShows(level, boxes, looking, 0, -80), true, '22 m ahead');
  assert.equal(cameraShows(level, boxes, looking, 7, -70), true, 'at the edge of the road ahead');
  assert.equal(cameraShows(level, boxes, { ...looking, yaw: Math.PI }, 0, -80), false, 'behind');
  assert.equal(cameraShows(level, boxes, looking, 0, -96), false, 'past the far plane');
  assert.equal(cameraShows(level, boxes, { ...looking, z: -40 }, 0, -60), false, 'behind the wrecked truck');
  session.dispose();
});

for (const [count, seed, path] of [[1, 7, walk], [1, 19, walk], [3, 11, walk], [1, 23, sprintAndReturn], [3, 29, sprintAndReturn]]) {
  test(`chapter 1 with ${count} player(s), ${path.name}: two minutes, no zombie appears in anybody's view, none from behind (seed ${seed})`, () => {
    const report = play({ count, seed, path });
    const summary = JSON.stringify({ ...report, seen: report.seen.length, behind: report.behind.length });
    assert.ok(report.spawned > 60, 'the horde keeps coming: ' + summary);
    // One player sprinting ahead without shooting leaves zombies behind to rest; coming back wakes them,
    // so that run must actually check some wakes rather than pass for want of any. (With three players
    // spread out, whether any rest depends on the seed, so that run checks only spawns.)
    if (path === sprintAndReturn && count === 1) assert.ok(report.woken > 0, 'resting zombies woke on the way back: ' + summary);
    assert.deepEqual(report.seen, [], 'seen appearing');
    assert.deepEqual(report.behind, [], 'spawned behind');
  });
}
