import { DirectionMix } from './DirectionMix.js';

const DEGREES = Math.PI / 180;

/**
 * How thick the road ahead of a player is kept. The ordinary spawn rate gives only a zombie or two in
 * the 15-35 m ahead of a player who runs (they pass through it in two seconds), so running straight on
 * would never be stopped. FrontDensity counts the living zombies in that zone ahead of each standing
 * player; when there are fewer than `target` the director tops it up at once and quickly, ignoring
 * `maxAlive` (but never the awake cap). Pure numbers: no Three.js, no DOM.
 */
export class FrontDensity {
  /** @param {{target: number, minDistance: number, maxDistance: number, halfAngle: number, interval: number}} front */
  constructor(front) {
    this.target = front.target;
    this.minDistance = front.minDistance;
    this.maxDistance = front.maxDistance;
    this.halfAngle = front.halfAngle * DEGREES;
    this.interval = front.interval;
    /** The player whose front is thinnest after `survey`, or null when every front has enough. */
    this.anchor = null;
    /** How many zombies short that front is. */
    this.missing = 0;
    this._ahead = { x: 0, z: 0 };
  }

  /** Living zombies in the zone ahead of one player. */
  count(ctx, controller, ahead) {
    const heading = Math.atan2(-ahead.x, -ahead.z);
    const near = this.minDistance * this.minDistance;
    const far = this.maxDistance * this.maxDistance;
    let count = 0;
    for (const enemy of ctx.enemies) {
      if (!enemy.active || !enemy.damageable.alive) continue;
      const dx = enemy.position.x - controller.x;
      const dz = enemy.position.z - controller.z;
      const distance = dx * dx + dz * dz;
      if (distance < near || distance > far) continue;
      if (Math.abs(DirectionMix.wrap(Math.atan2(-dx, -dz) - heading)) <= this.halfAngle) count++;
    }
    return count;
  }

  /**
   * Looks at every standing player's front and remembers the one that lacks the most.
   * @param {ForwardGuide} guide
   * @param {number} [target]  how many it should hold right now (a thinner horde early on); `target` by default
   * @returns {boolean} true when some front is below the target
   */
  survey(ctx, standing, guide, target = this.target) {
    this.anchor = null;
    this.missing = 0;
    for (const player of standing) {
      const controller = player.controller;
      const ahead = guide.forward(controller.x, controller.z, Number.isFinite(controller.yaw) ? controller.yaw : 0, this._ahead);
      const missing = target - this.count(ctx, controller, ahead);
      if (missing > this.missing) {
        this.missing = missing;
        this.anchor = controller;
      }
    }
    return this.anchor !== null;
  }
}
