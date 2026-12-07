import { ThrownObject } from './ThrownObject.js';
import { AcidPool } from './AcidPool.js';

/**
 * A glob of acid the boss spat, in flight: it bursts on the first wall or the ground and leaves an AcidPool
 * on the ground there. `pool` is passed on to the pool (radius, seconds, damagePerSecond, tickSeconds).
 */
export class AcidGlob extends ThrownObject {
  constructor(options, pool = {}) {
    super('acid', options);
    this.pool = pool;
  }

  onWall(ctx) {
    return this.splash(ctx);
  }

  onGround(ctx) {
    return this.splash(ctx);
  }

  splash(ctx) {
    ctx.effects.push(new AcidPool({ x: this.position.x, y: 0, z: this.position.z }, ctx.time, this.ownerId, this.pool));
    return false;
  }
}
