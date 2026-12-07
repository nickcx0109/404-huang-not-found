import { WaveDirector } from './WaveDirector.js';
import { SPAWN_TYPES } from './WaveTable.js';
import { StreamSettings } from './StreamSettings.js';

/** Seconds to wait before looking for a free spot again after every sample was blocked. */
export const STREAM_RETRY_SECONDS = 0.25;
/** A zombie never appears closer than this (metres) to a player standing (or lying) on a spawn area. */
export const STREAM_PLAYER_CLEARANCE = 3;
const ATTEMPTS = 32;

/**
 * A WaveDirector with no waves for a place the players hold (chapter 2): zombies keep coming out of the
 * level's zombie spawn areas, one every `spawnInterval` seconds while fewer than `maxAlive` are alive (more
 * with extra players), so the fight never pauses for a break. The kind of each is drawn by weight.
 *
 * All numbers come from the level's `stream` block (StreamSettings).
 */
export class StreamDirector extends WaveDirector {
  /** @param {object|StreamSettings} data  a level's `stream` block, already scaled by Difficulty if wanted */
  constructor(data) {
    super();
    this.settings = data instanceof StreamSettings ? data : new StreamSettings(data);
    this._wait = 0;
  }

  /** The stream never runs out, so Session does not end the wave or start a break. */
  get openEnded() { return true; }

  start(wave, ctx) {
    if (!ctx.level.spawns.zombies.length) throw new Error('Play mode needs zombie spawn areas');
    this._wait = 0; // The first zombie is due at once, then one every interval.
  }

  update(dt, ctx) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Stream update dt must be non-negative and finite');
    this._wait = Math.max(0, this._wait - dt); // Never bank missed intervals while the field is full.
  }

  nextSpawn(ctx, result) {
    if (this._wait > 1e-9) return false;
    let alive = 0;
    for (const enemy of ctx.enemies) if (enemy.damageable.alive) alive++;
    if (alive >= this.settings.maxAliveFor(ctx.players.length)) return false;
    const areas = ctx.level.spawns.zombies;
    const radius = ctx.pathFinder.radius;
    const bounds = ctx.collision.bounds;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const area = areas[Math.floor(ctx.rng() * areas.length)];
      const angle = ctx.rng() * Math.PI * 2;
      const offset = Math.sqrt(ctx.rng()) * area.r;
      const x = area.x + Math.cos(angle) * offset;
      const z = area.z + Math.sin(angle) * offset;
      if (x - radius < bounds.minX || x + radius > bounds.maxX ||
          z - radius < bounds.minZ || z + radius > bounds.maxZ ||
          ctx.collision.hit(x, z, radius, 0, ctx.pathFinder.height) ||
          StreamDirector.nearPlayer(ctx.players, x, z)) continue;
      result.type = this._pickType(ctx.rng);
      result.x = x;
      result.y = 0;
      result.z = z;
      this._wait = this.settings.spawnInterval;
      return true;
    }
    // Every sample was blocked (a player or prop on the area): try again shortly.
    this._wait = STREAM_RETRY_SECONDS;
    return false;
  }

  /** True when a player is within STREAM_PLAYER_CLEARANCE of (x, z): the collision world holds walls, not players. */
  static nearPlayer(players, x, z) {
    for (const player of players) {
      const at = player.position;
      if (at && Math.hypot(at.x - x, at.z - z) < STREAM_PLAYER_CLEARANCE) return true;
    }
    return false;
  }

  _pickType(rng) {
    let roll = rng() * this.settings.totalWeight;
    let last = SPAWN_TYPES[0];
    for (const type of SPAWN_TYPES) {
      const weight = this.settings.types[type];
      if (weight === 0) continue;
      last = type;
      roll -= weight;
      if (roll < 0) return type;
    }
    return last;
  }
}
