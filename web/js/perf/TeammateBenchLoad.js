import { createSession } from '../game/createSession.js';
import { LocalSquad } from '../bots/LocalSquad.js';
import { seededRandom } from '../core/seededRandom.js';

const SPEED = 2.5;
const NEAREST_RANK = (sorted, q) => sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)];

/**
 * A single-player run nobody sees, for the browser bench (G78): the level's own GameSession with one person who
 * walks a fixed back-and-forth line and cannot be hurt, and `count` AI teammates played by a LocalSquad. Each
 * frame steps the squad and the session like LocalMode.frame does; every BotSquad.update is timed. Seeded, so two
 * runs on one machine make the same moves.
 */
export class TeammateBenchLoad {
  static MAX = 2;

  /** @param {{level, collision?, count: number, seed?: number, clock?: () => number}} parts */
  constructor({ level, collision, count, seed = 7, clock = () => performance.now() }) {
    if (!Number.isInteger(count) || count < 1 || count > TeammateBenchLoad.MAX) {
      throw new RangeError(`Bench teammates must be a whole number from 1 to ${TeammateBenchLoad.MAX}`);
    }
    this.count = count;
    this._times = [];
    this._enemiesMax = 0;
    const spawn = level.spawns.players[0];
    this.person = { x: spawn.x, y: 0, z: spawn.z, yaw: (spawn.yaw ?? 0) * Math.PI / 180, pitch: 0, speedMultiplier: 1 };
    this.session = createSession(level, {
      players: [{ id: 'player-local', controller: this.person }], collision, rng: seededRandom(seed),
    });
    const [local] = this.session.context.players;
    local.damageable.maxHealth = local.damageable.health = 1e9;
    this.squad = new LocalSquad({
      session: this.session,
      botOptions: { randomFor: index => seededRandom(seed + 100 + index) },
      clock, onStep: ms => this._times.push(ms),
    });
    this.squad.resize(count);
    this.session.start();
    this._line = this._chooseLine(spawn);
    this._travelled = 0;
  }

  /** 10 m along the spawn's facing and back, or 4 m when a wall is in the way. */
  _chooseLine(spawn) {
    const dx = -Math.sin(this.person.yaw);
    const dz = -Math.cos(this.person.yaw);
    const free = this.session.context.pathFinder;
    const length = [10, 4].find(metres => free.lineFree(spawn.x, spawn.z, spawn.x + dx * metres, spawn.z + dz * metres)) ?? 0;
    return { x: spawn.x, z: spawn.z, dx, dz, length };
  }

  /** @param {number} dt seconds, at most 0.05 (the caller clamps) */
  update(dt) {
    const { x, z, dx, dz, length } = this._line;
    if (length > 0) {
      this._travelled += SPEED * dt;
      const lap = this._travelled % (2 * length);
      const along = lap <= length ? lap : 2 * length - lap;
      this.person.x = x + dx * along;
      this.person.z = z + dz * along;
    }
    this.squad.step(dt);
    this.session.update(dt);
    this._enemiesMax = Math.max(this._enemiesMax, this.session.context.enemies.length);
  }

  /** Forgets the warm-up: only steps taken after this are counted. */
  startSampling() {
    this._times.length = 0;
    this._enemiesMax = 0;
  }

  summary() {
    const sorted = [...this._times].sort((a, b) => a - b);
    const steps = sorted.length;
    const sum = sorted.reduce((total, ms) => total + ms, 0);
    return {
      count: this.count,
      steps,
      meanMs: steps ? sum / steps : 0,
      p50Ms: steps ? NEAREST_RANK(sorted, 0.5) : 0,
      p95Ms: steps ? NEAREST_RANK(sorted, 0.95) : 0,
      maxMs: steps ? sorted[steps - 1] : 0,
      enemiesMax: this._enemiesMax,
    };
  }

  dispose() {
    this.squad.dispose();
    this.session.dispose();
  }
}
