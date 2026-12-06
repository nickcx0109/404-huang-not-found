import { WaveDirector } from './WaveDirector.js';
import { SPAWN_TYPES } from './WaveTable.js';
import { HordeSettings } from './horde/HordeSettings.js';
import { AmbushSettings } from './horde/AmbushSettings.js';
import { AmbushGroup, AMBUSH_STATES } from './horde/AmbushGroup.js';
import { createSight } from './horde/HordeSight.js';
import { createGuide } from './horde/ForwardGuide.js';

/** Seconds before a group looks for another spot after it found none. */
export const AMBUSH_RETRY_SECONDS = 0.25;
const ATTEMPTS = 16;

/**
 * The fixed part of a level's horde: groups of zombies placed at set spots along the road. A group is put out
 * when a living player comes within `spawnDistance` of it (past the fog, and in any case only on spots nobody
 * can see, asked of the same HordeSight the ambient horde uses), its zombies stand guard (GuardPost) until a player
 * is close or one is hurt, and once all are out the group is done: kill them and that stretch of road stays empty.
 * It keeps to the awake cap of the level's `horde` block. Meant to be layered with an AmbientHordeDirector
 * (LayeredDirector) that supplies the thin random trickle.
 *
 * All numbers come from the level's `ambush` block (AmbushSettings) and `horde` block (HordeSettings).
 */
export class AmbushDirector extends WaveDirector {
  /**
   * @param {object|AmbushSettings} ambush  a level's `ambush` block
   * @param {object|HordeSettings} horde  a level's `horde` block (the sight, the awake cap and the kinds)
   * @param {{markers?: ReadonlyArray<object>, countScale?: number}} [options]  passed to AmbushSettings
   */
  constructor(ambush, horde, options = {}) {
    super();
    this.settings = ambush instanceof AmbushSettings ? ambush : new AmbushSettings(ambush, options);
    this.horde = horde instanceof HordeSettings ? horde : new HordeSettings(horde);
    if (this.settings.spawnDistance <= this.horde.fogDistance) {
      throw new RangeError('ambush.spawnDistance must be beyond horde.fogDistance, so nobody sees a group appear');
    }
    if (this.settings.spawnDistance >= this.horde.reclaimDistance) {
      throw new RangeError('ambush.spawnDistance must be below horde.reclaimDistance');
    }
    this.sight = createSight(this.horde);
    /** Which way is ahead along the road for a player (the same guide the ambient horde uses). */
    this.guide = createGuide(this.horde);
    /** One state per group, in the order of the level file. */
    this.groups = this.settings.groups.map(spec => new AmbushGroup(spec));
    this._clock = 0;
    this._watchers = [];
    this._standing = [];
    this._ahead = { x: 0, z: 0 };
  }

  /** The groups never run out of anything to wait for, so Session does not end the wave or start a break. */
  get openEnded() { return true; }

  /** How many zombies the groups have put out so far. */
  get placed() { return this.groups.reduce((sum, group) => sum + group.placed, 0); }

  start(wave, ctx) {
    this.sight.bind(ctx);
    this._clock = 0;
    this.groups = this.settings.groups.map(spec => new AmbushGroup(spec));
  }

  update(dt, ctx) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Ambush update dt must be non-negative and finite');
    this._clock += dt;
  }

  nextSpawn(ctx, result) {
    const standing = this._standing;
    standing.length = 0;
    for (const player of ctx.players) if (player.damageable.alive && !player.downed) standing.push(player);
    if (standing.length === 0) return false;
    let watched = false;
    let room = null;
    for (const group of this.groups) {
      if (group.state === AMBUSH_STATES.DONE) continue;
      if (group.state === AMBUSH_STATES.WAITING) {
        if (this._nearest(group.spec, standing) > this.settings.spawnDistance) continue;
        group.begin(this.settings.countFor(group.spec, ctx.players.length), this._clock + this.settings.patience);
      }
      if (this._clock > group.deadline) {
        group.finish();
        continue;
      }
      if (this._clock < group.nextTryAt) continue;
      if (room === null) room = this._room(ctx);
      if (room <= 0) return false;
      if (!watched) {
        this.sight.watchers(ctx.players, standing, this._watchers);
        watched = true;
      }
      if (!this._place(ctx, group, standing, result)) {
        group.nextTryAt = this._clock + AMBUSH_RETRY_SECONDS;
        continue;
      }
      result.guard = group.post;
      group.place();
      return true;
    }
    return false;
  }

  /** How many more zombies may be awake in the field. */
  _room(ctx) {
    let awake = 0;
    for (const enemy of ctx.enemies) if (enemy.active && enemy.damageable.alive) awake++;
    return this.horde.maxAwakeFor(ctx.players.length) - awake;
  }

  _nearest(spec, standing) {
    let best = Infinity;
    for (const player of standing) best = Math.min(best, Math.hypot(player.controller.x - spec.x, player.controller.z - spec.z));
    return best;
  }

  /** Picks an empty, unseen spot within the group's radius into `result`; true when one was found. */
  _place(ctx, group, standing, result) {
    const spec = group.spec;
    const radius = ctx.pathFinder.radius;
    const bounds = ctx.collision.bounds;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const angle = ctx.rng() * Math.PI * 2;
      const offset = Math.sqrt(ctx.rng()) * spec.radius;
      const x = spec.x + Math.cos(angle) * offset;
      const z = spec.z + Math.sin(angle) * offset;
      if (x - radius < bounds.minX || x + radius > bounds.maxX ||
          z - radius < bounds.minZ || z + radius > bounds.maxZ ||
          ctx.collision.hit(x, z, radius, 0, ctx.pathFinder.height)) continue;
      if (!this._clearOf(standing, x, z) || !this._notBehind(standing, x, z) || !this.sight.unseen(this._watchers, x, z)) continue;
      result.type = this._pickType(ctx.rng, spec.types ?? this.horde.types);
      result.x = x;
      result.y = 0;
      result.z = z;
      return true;
    }
    return false;
  }

  /** True when no standing player is closer than `minDistance` to (x, z). */
  _clearOf(standing, x, z) {
    for (const player of standing) {
      if (Math.hypot(player.controller.x - x, player.controller.z - z) < this.horde.minDistance) return false;
    }
    return true;
  }

  /**
   * True when (x, z) is ahead of, or beside, at least one standing player along the road. A group the players ran
   * past before it could be put out is not put out behind them: nothing appears at their backs.
   */
  _notBehind(standing, x, z) {
    for (const player of standing) {
      const controller = player.controller;
      const ahead = this.guide.forward(controller.x, controller.z, Number.isFinite(controller.yaw) ? controller.yaw : 0, this._ahead);
      if ((x - controller.x) * ahead.x + (z - controller.z) * ahead.z >= 0) return true;
    }
    return false;
  }

  _pickType(rng, weights) {
    let total = 0;
    for (const type of SPAWN_TYPES) total += weights[type];
    let roll = rng() * total;
    for (const type of SPAWN_TYPES) {
      if (weights[type] > 0 && roll < weights[type]) return type;
      roll -= weights[type];
    }
    return SPAWN_TYPES.find(type => weights[type] > 0);
  }
}
