import { DormantHorde } from './DormantHorde.js';
import { DirectionMix } from './DirectionMix.js';
import { createGuide } from './ForwardGuide.js';
import { createRestSight } from './HordeSight.js';

const DEGREES = Math.PI / 180;

/**
 * Level of detail for a horde: a zombie left far behind and out of sight stops being a zombie and
 * becomes a record (DormantHorde), and becomes a zombie again when the players come back for it.
 *
 * - Resting: farther than `sleepDistance` from every player (past the fog, so nobody sees it go) and not in the
 *   `aheadAngle` cone along the road ahead of the nearest player. It leaves the field (GameSession.despawn:
 *   no mesh, no brain, no path search, no snapshot entry) and no longer counts towards `maxAlive`, so the
 *   director fills its place in front.
 * - Waking: a resting zombie within `wakeDistance` of any player (closer than `sleepDistance`, so it does not
 *   flicker at the edge) returns with its type, position and health, nearest first, at most `wakePerCheck`
 *   per check and never above the awake cap.
 * - With a `sight` block (CameraSight) a zombie only rests where nobody sees it vanish and only wakes where nobody
 *   sees it appear; a resting one that would be seen waits, and stops drifting just inside `wakeDistance` meanwhile, so
 *   the ones held back do not pile up beside the players. Without it nobody is asked (BlindSight), as before.
 *
 * It runs every `interval` seconds, not every step. It is a collaborator of GameSession like CrowdSeparation,
 * so single player and the online server (one createSession) behave the same.
 */
export class HordeLod {
  /** @param {HordeSettings} settings  with a `rest` block */
  constructor(settings, { dormant = settings.rest ? new DormantHorde(settings.rest.maxDormant) : null } = {}) {
    if (!settings.rest) throw new TypeError('HordeLod needs horde.rest settings');
    this.settings = settings;
    this.rest = settings.rest;
    this.dormant = dormant;
    this.guide = createGuide(settings);
    /** Who must not see a zombie rest or wake (BlindSight, nobody, unless the level has a `sight` block). */
    this.sight = createRestSight(settings);
    /**
     * How close resting zombies drift: right up to the players, or, when sight is checked, to a metre inside
     * `wakeDistance`, where one waits to wake as soon as nobody is looking.
     */
    this.stop = settings.sight ? Math.max(0.5, this.rest.wakeDistance - 1) : 0.5;
    this._bound = null;
    this._watchers = [];
    this._clock = 0;
    this._pending = 0;
    this._ahead = { x: 0, z: 0 };
    this._standing = [];
    this._spawn = { x: 0, y: 0, z: 0 };
    this._step = { x: 0, z: 0 };
    /** Totals since the start, for the debug read-out and tests. */
    this.stats = { rested: 0, woken: 0 };
  }

  /**
   * Called once per step by GameSession. Does its work every `interval` seconds, with the time since the last
   * check (the zombies that rest drift by that much).
   */
  update(dt, session) {
    this._pending += dt;
    this._clock += dt;
    if (this._clock + 1e-9 < this.rest.interval) return;
    this._clock = 0;
    const elapsed = this._pending;
    this._pending = 0;
    const ctx = session.context;
    const standing = this._standing;
    standing.length = 0;
    for (const player of ctx.players) if (player.damageable.alive) standing.push(player);
    if (standing.length === 0) return;
    if (this._bound !== ctx) {
      this.sight.bind(ctx);
      this._bound = ctx;
    }
    this.sight.watchers(ctx.players, standing, this._watchers);
    this.restFar(session, standing);
    this.dormant.drift(elapsed, standing, ctx.collision, ctx.pathFinder.radius, ctx.pathFinder.height, this.rest.drift, this._step, this.stop);
    this.wakeNear(session, standing);
  }

  /** True when this zombie may rest: far from everyone, and not on the road ahead of the nearest player. */
  mayRest(enemy, standing) {
    const limit = this.rest.sleepDistance * this.rest.sleepDistance;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const player of standing) {
      const controller = player.controller;
      const dx = enemy.position.x - controller.x;
      const dz = enemy.position.z - controller.z;
      const distance = dx * dx + dz * dz;
      if (distance < limit) return false;
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = controller;
      }
    }
    const dx = enemy.position.x - nearest.x;
    const dz = enemy.position.z - nearest.z;
    const yaw = Number.isFinite(nearest.yaw) ? nearest.yaw : 0;
    const ahead = this.guide.forward(nearest.x, nearest.z, yaw, this._ahead);
    const bearing = DirectionMix.wrap(Math.atan2(-dx, -dz) - Math.atan2(-ahead.x, -ahead.z));
    return Math.abs(bearing) > this.rest.aheadAngle * DEGREES;
  }

  restFar(session, standing) {
    const enemies = session.context.enemies;
    for (let index = enemies.length - 1; index >= 0; index--) {
      const enemy = enemies[index];
      if (!enemy.active || !enemy.damageable.alive || enemy.fusing || !this.mayRest(enemy, standing)) continue;
      if (!this.sight.unseen(this._watchers, enemy.position.x, enemy.position.z)) continue;
      this.dormant.add(enemy.type, enemy.position.x, enemy.position.z, enemy.damageable.health, enemy.speed, standing);
      session.despawn(enemy);
      this.stats.rested++;
    }
  }

  wakeNear(session, standing) {
    const ctx = session.context;
    const dormant = this.dormant;
    const limit = this.rest.wakeDistance * this.rest.wakeDistance;
    const cap = this.settings.maxAwakeFor(ctx.players.length);
    let awake = 0;
    for (const enemy of ctx.enemies) if (enemy.active && enemy.damageable.alive) awake++;
    for (let woken = 0; woken < this.rest.wakePerCheck && awake < cap; woken++) {
      // The nearest resting zombie within reach of anyone.
      let best = -1;
      let bestDistance = limit;
      for (let index = 0; index < dormant.size; index++) {
        const record = dormant.at(index);
        const near = DormantHorde.nearest(record.x, record.z, standing);
        const distance = (near.x - record.x) * (near.x - record.x) + (near.z - record.z) * (near.z - record.z);
        if (distance < bestDistance && !ctx.collision.hit(record.x, record.z, ctx.pathFinder.radius, 0, ctx.pathFinder.height) &&
            this.sight.unseen(this._watchers, record.x, record.z)) {
          bestDistance = distance;
          best = index;
        }
      }
      if (best < 0) return;
      const record = dormant.at(best);
      this._spawn.x = record.x;
      this._spawn.z = record.z;
      const enemy = session.factory.create(record.type, this._spawn);
      enemy.damageable.health = Math.min(enemy.damageable.maxHealth, record.health);
      ctx.enemies.push(enemy);
      dormant.removeAt(best);
      awake++;
      this.stats.woken++;
    }
  }
}
