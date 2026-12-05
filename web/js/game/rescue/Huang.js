export const HUANG_STATES = Object.freeze({ HIDDEN: 'hidden', RISING: 'rising', WALKING: 'walking', WAITING: 'waiting' });

/** Seconds from appearing (lying) to standing, the first LIE_SHARE of it lying still; metres per second walking. */
export const HUANG_RULES = Object.freeze({ riseSeconds: 2.5, walkSpeed: 1.8 });

/** Radians, 0 = facing -Z; `+ 0` turns a straight-ahead -0 into 0. */
const facing = (dx, dz) => Math.atan2(-dx, -dz) + 0;

/**
 * Huang after the roof boss (docs/story/final-boss.md): hidden, then lying where the boss fell and getting
 * up (rising), then walking a route he was given, then waiting at its end. Pure state; he is not an entity
 * (no collider, nothing can hurt him).
 */
export class Huang {
  /** @param {{riseSeconds: number, walkSpeed: number}} [rules] */
  constructor(rules = HUANG_RULES) {
    const { riseSeconds, walkSpeed } = rules;
    if (!(Number.isFinite(riseSeconds) && riseSeconds > 0) || !(Number.isFinite(walkSpeed) && walkSpeed > 0)) {
      throw new RangeError('Invalid Huang rules');
    }
    this.rules = rules;
    this.state = HUANG_STATES.HIDDEN;
    this.x = 0;
    this.z = 0;
    /** Radians, 0 = facing -Z (the convention of the snapshots). */
    this.yaw = 0;
    this._age = 0;
    this._goalYaw = 0;
    this._route = [];
    this._status = { state: this.state, x: 0, z: 0, yaw: 0, rise: 0 };
  }

  /** 0 lying .. 1 standing. */
  get rise() {
    if (this.state === HUANG_STATES.HIDDEN) return 0;
    if (this.state === HUANG_STATES.RISING) return Math.min(1, this._age / this.rules.riseSeconds);
    return 1;
  }

  get arrived() { return this.state === HUANG_STATES.WAITING; }

  /** The same object every call, refreshed. */
  get status() {
    const status = this._status;
    status.state = this.state;
    status.x = this.x;
    status.z = this.z;
    status.yaw = this.yaw;
    status.rise = this.rise;
    return status;
  }

  /**
   * Appears lying at `at`; once up he walks `route` (the last point is the goal) and faces `goalYaw` there.
   * @returns {boolean} false (nothing changed) unless he was hidden
   */
  emerge(at, route, goalYaw) {
    if (this.state !== HUANG_STATES.HIDDEN) return false;
    this.x = at.x;
    this.z = at.z;
    this._route = route.map(point => ({ x: point.x, z: point.z }));
    this._goalYaw = goalYaw;
    const first = this._route[0];
    this.yaw = first && Math.hypot(first.x - this.x, first.z - this.z) > 1e-6
      ? facing(first.x - this.x, first.z - this.z) : goalYaw;
    this._age = 0;
    this.state = HUANG_STATES.RISING;
    return true;
  }

  update(dt) {
    if (this.state === HUANG_STATES.RISING) {
      this._age += dt;
      if (this._age >= this.rules.riseSeconds) this._standUp();
    } else if (this.state === HUANG_STATES.WALKING) {
      this._walk(dt);
    }
  }

  _standUp() {
    if (this._route.length > 0) {
      this.state = HUANG_STATES.WALKING;
    } else {
      this.state = HUANG_STATES.WAITING;
      this.yaw = this._goalYaw;
    }
  }

  _walk(dt) {
    let budget = this.rules.walkSpeed * dt;
    while (budget > 0 && this._route.length > 0) {
      const next = this._route[0];
      const dx = next.x - this.x;
      const dz = next.z - this.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= budget) {
        this.x = next.x;
        this.z = next.z;
        budget -= distance;
        this._route.shift();
        if (distance > 0) this.yaw = facing(dx, dz);
      } else {
        this.x += dx / distance * budget;
        this.z += dz / distance * budget;
        this.yaw = facing(dx, dz);
        budget = 0;
      }
    }
    if (this._route.length === 0) {
      this.state = HUANG_STATES.WAITING;
      this.yaw = this._goalYaw;
    }
  }
}
