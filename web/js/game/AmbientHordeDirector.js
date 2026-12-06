import { WaveDirector } from './WaveDirector.js';
import { ENEMY_TYPES } from './WaveTable.js';
import { HordeSettings } from './horde/HordeSettings.js';
import { DirectionMix } from './horde/DirectionMix.js';
import { createGuide } from './horde/ForwardGuide.js';
import { FrontDensity } from './horde/FrontDensity.js';
import { createRamp } from './horde/HordeRamp.js';
import { createSight } from './horde/HordeSight.js';
import { createPlacement } from './horde/SpawnPlacement.js';
import { LineOfSight } from '../pickups/LineOfSight.js';

/** Seconds to wait before looking for a spawn point again after none was found. */
export const HORDE_RETRY_SECONDS = 0.25;
const ATTEMPTS = 24;
/** Route searches per spawn; they cost more than the other checks, so only a few points get one. */
const PATH_CHECKS = 4;
/** Height above the ground of the ray that tells whether a zombie could simply walk straight to the player. */
const FEET_HEIGHT = 0.25;

/**
 * A WaveDirector with no waves: zombies keep arriving around the players for as long as the chapter
 * runs (chapter 1 on the road). A new one appears every `spawnInterval` seconds on a ring round a
 * player, more of them ahead along the road than beside or behind, never in sight and always on a
 * spot they can walk to. A zombie left far behind is quietly handed back (`nextReclaim`), which frees
 * its place for a new one in front, so the faster the players run the thicker it gets ahead. With a `front`
 * block it also keeps the road ahead thick (FrontDensity) however fast they run; with a `rest` block the ones
 * left behind are put to rest by HordeLod before they are ever handed back. With a `ramp` block it starts thin
 * and grows as the players get along the road (HordeRamp): the head counts, the waits and the mix of kinds
 * are all asked of the ramp, which passes them through untouched when there is no ramp. When the wait is over the
 * ramp's `batch()` says how many zombies arrive together (one unless a ZoneRamp asks for more); a batch ends early when
 * the head count is reached or no spawn point fits, and the wait then starts. Whether a player could see
 * a point is asked of a HordeSight (the camera's view with a `sight` block), and where exactly beside the road the
 * zombie stands of a SpawnPlacement (the edge of the woods with a `woods` block); without them, the original tests.
 *
 * All numbers come from the level's `horde` block (HordeSettings); the director has none of its own.
 */
export class AmbientHordeDirector extends WaveDirector {
  /** @param {object|HordeSettings} data  a level's `horde` block, already scaled by Difficulty if wanted */
  constructor(data) {
    super();
    this.settings = data instanceof HordeSettings ? data : new HordeSettings(data);
    this.mix = new DirectionMix(this.settings.directions, this.settings.arcs);
    this.guide = createGuide(this.settings);
    /** Keeps the road ahead thick, or null when the level did not ask for it. */
    this.front = this.settings.front ? new FrontDensity(this.settings.front) : null;
    /** How strong the horde is at the players' progress (full strength when the level has no ramp). */
    this.ramp = createRamp(this.settings, this.guide);
    /** Whether a player could see a point (Strategy: the original test, or the camera's view). */
    this.sight = createSight(this.settings);
    /** Where the chosen direction and distance put the zombie (Strategy: on the ring, or at the edge of the woods). */
    this.placement = createPlacement(this.settings);
    this._watchers = [];
    this._allowed = (x, z) => this._inMix(x, z);
    this._wait = 0;
    this._ahead = { x: 0, z: 0 };
    this._standing = [];
    this._from = { position: { x: 0, y: 0, z: 0 } };
    this._to = { position: { x: 0, y: 0, z: 0 } };
    this._anchor = null;
    /** True while the current spawn is a top-up of the road ahead: it comes from the front and from beyond the fog. */
    this._topUp = false;
    this._sight = null;
    this._feet = null;
    this._route = null;
    /** Zombies of the current batch still to come (0 between batches). */
    this._burst = 0;
    /** The wait to take when the current batch ends, whichever way it ends. */
    this._interval = 0;
  }

  /** The horde never runs out, so Session does not end the wave or start a break. */
  get openEnded() { return true; }

  start(wave, ctx) {
    this._sight = new LineOfSight(ctx.collision);
    this._feet = new LineOfSight(ctx.collision, { height: FEET_HEIGHT });
    this.sight.bind(ctx);
    this._route ??= ctx.pathFinder.createRoute();
    this._wait = 0; // The first zombie is due at once, then one every interval.
    this._burst = 0;
  }

  update(dt, ctx) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Horde update dt must be non-negative and finite');
    this._wait = Math.max(0, this._wait - dt); // Never bank missed intervals while the field is full.
  }

  nextSpawn(ctx, result) {
    const bursting = this._burst > 0;
    if (!this._sight || (!bursting && this._wait > 1e-9)) return false;
    const standing = this._standing;
    standing.length = 0;
    for (const player of ctx.players) if (player.damageable.alive && !player.downed) standing.push(player);
    if (standing.length === 0) return this._endBurst();
    this.sight.watchers(ctx.players, standing, this._watchers);
    const ramp = this.ramp;
    ramp.survey(standing);
    let alive = 0;
    for (const enemy of ctx.enemies) if (enemy.damageable.alive) alive++;
    // A thin road ahead is filled up to the awake cap, whatever `maxAlive` says; otherwise the ordinary limit holds.
    this._topUp = this.front !== null && this.front.survey(ctx, standing, this.guide, ramp.count(this.front.target)) &&
      alive < ramp.count(this.settings.maxAwakeFor(ctx.players.length));
    if (!this._topUp && alive >= ramp.count(this.settings.maxAliveFor(ctx.players.length))) return this._endBurst();

    let pathChecks = PATH_CHECKS;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      if (!this._candidate(ctx, standing)) continue;
      if (!this._walkable(ctx, this._to.position, this._anchor)) {
        if (--pathChecks === 0) break;
        continue;
      }
      result.type = this._pickType(ctx.rng);
      result.x = this._to.position.x;
      result.y = 0;
      result.z = this._to.position.z;
      this._interval = ramp.interval(this._topUp ? this.front.interval : this.settings.spawnInterval);
      // A top-up of the road ahead stays one at a time; the others come in the ramp's batch.
      this._burst = (bursting ? this._burst : this._topUp ? 1 : Math.max(1, ramp.batch())) - 1;
      if (this._burst === 0) this._wait = this._interval;
      return true;
    }
    // Nothing fit this time (walls, eyes on every point): a batch under way ends here, otherwise try again shortly.
    if (bursting) return this._endBurst();
    this._wait = HORDE_RETRY_SECONDS;
    return false;
  }

  /** Ends a batch that cannot go on (the head count is reached, nobody to spawn for, no point fits): the wait starts now. */
  _endBurst() {
    if (this._burst > 0) {
      this._burst = 0;
      this._wait = this._interval;
    }
    return false;
  }

  nextReclaim(ctx) {
    const limit = this.settings.reclaimDistance * this.settings.reclaimDistance;
    for (const enemy of ctx.enemies) {
      if (!enemy.active || !enemy.damageable.alive || enemy.fusing) continue;
      let nearest = Infinity;
      for (const player of ctx.players) {
        if (!player.damageable.alive) continue;
        const dx = player.controller.x - enemy.position.x;
        const dz = player.controller.z - enemy.position.z;
        nearest = Math.min(nearest, dx * dx + dz * dz);
      }
      if (nearest > limit && nearest !== Infinity) return enemy;
    }
    return null;
  }

  /** Picks a point round a random standing player into `_to`; true when it passes every cheap check. */
  _candidate(ctx, standing) {
    const settings = this.settings;
    const anchor = this._topUp ? this.front.anchor : standing[Math.floor(ctx.rng() * standing.length)].controller;
    this._anchor = anchor;
    const yaw = Number.isFinite(anchor.yaw) ? anchor.yaw : 0;
    const ahead = this.guide.forward(anchor.x, anchor.z, yaw, this._ahead);
    const bearing = this._topUp ? this.mix.pickFront(ctx.rng) : this.mix.pick(ctx.rng);
    const heading = Math.atan2(-ahead.x, -ahead.z) + bearing;
    // A top-up starts beyond the fog (where nobody can see it appear), at the near edge of the zone it fills.
    const nearest = this._topUp ? Math.max(settings.minDistance, Math.min(settings.fogDistance, settings.maxDistance - 1)) : settings.minDistance;
    const distance = nearest + ctx.rng() * (settings.maxDistance - nearest);
    const to = this._to.position;
    if (!this.placement.place(anchor, heading, distance, ctx.rng, this._allowed, to)) return false;
    const x = to.x;
    const z = to.z;
    const radius = ctx.pathFinder.radius;
    const bounds = ctx.collision.bounds;
    if (x - radius < bounds.minX || x + radius > bounds.maxX ||
        z - radius < bounds.minZ || z + radius > bounds.maxZ ||
        ctx.collision.hit(x, z, radius, 0, ctx.pathFinder.height)) return false;
    for (const player of standing) {
      if (Math.hypot(player.controller.x - x, player.controller.z - z) < settings.minDistance) return false;
    }
    return this.sight.unseen(this._watchers, x, z);
  }

  /** True when (x, z) lies, from the current anchor, in a direction the mix spawns from (never behind with `back: 0`). */
  _inMix(x, z) {
    const anchor = this._anchor;
    const toPoint = Math.atan2(-(x - anchor.x), -(z - anchor.z));
    return this.mix.allows(toPoint - Math.atan2(-this._ahead.x, -this._ahead.z));
  }

  /**
   * True when a zombie at `point` can walk to the player without going much further than the straight line.
   * Nothing standing in the way at the feet or the chest means it can simply walk; otherwise ask the path finder.
   */
  _walkable(ctx, point, player) {
    this._from.position.x = player.x;
    this._from.position.y = player.y ?? 0;
    this._from.position.z = player.z;
    if (this._feet.clear(this._from, this._to) && this._sight.clear(this._from, this._to)) return true;
    return this._searchRoute(ctx, point, player);
  }

  _searchRoute(ctx, point, player) {
    const route = this._route;
    if (!ctx.pathFinder.findPathInto(point.x, point.z, player.x, player.z, route)) return false;
    let length = 0;
    let x = point.x;
    let z = point.z;
    for (let index = 0; index < route.length; index++) {
      const nextX = route.points[index * 2];
      const nextZ = route.points[index * 2 + 1];
      length += Math.hypot(nextX - x, nextZ - z);
      x = nextX;
      z = nextZ;
    }
    length += Math.hypot(player.x - x, player.z - z);
    const straight = Math.hypot(player.x - point.x, player.z - point.z);
    return length <= straight * this.settings.maxPathRatio;
  }

  _pickType(rng) {
    let total = 0;
    for (const type of ENEMY_TYPES) total += this.ramp.weight(type, this.settings.types[type]);
    let roll = rng() * total;
    for (const type of ENEMY_TYPES) {
      const weight = this.ramp.weight(type, this.settings.types[type]);
      if (weight > 0 && roll < weight) return type;
      roll -= weight;
    }
    return ENEMY_TYPES.find(type => this.ramp.weight(type, this.settings.types[type]) > 0);
  }
}
