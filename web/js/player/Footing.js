import { JumpMotion } from './JumpMotion.js';
import { EyeSmoother } from './EyeSmoother.js';
import { PLAYER_BODY } from './PlayerBody.js';

/**
 * How a player gets over low things, in metres. Shared by the browser's Footing and the server's
 * FeetCheck so both sides agree on what can be climbed.
 */
export const FOOTING = Object.freeze({
  /** A box this much above the feet (or less) is stepped onto by walking into it. */
  stepHeight: 0.45,
  /**
   * The most a box top may be above where the current jump started. A jump peaks near 0.81 m, so a
   * box up to this height can be reached by jumping at it; anything taller still blocks.
   */
  maxClimb: 0.85,
});

/**
 * The player's feet: where they stand (on the ground or on top of a box), stepping onto low boxes,
 * jumping, falling and landing. Walls and tall boxes still stop the body, so this only changes what
 * counts as "low". Works on x, z handed in by the caller and keeps the vertical state itself.
 * No three.js and no DOM, so the server can run the same rules.
 */
export class Footing {
  /**
   * @param {CollisionWorld} collision
   * @param {{body?: object, rules?: typeof FOOTING, jump?: JumpMotion, eyes?: EyeSmoother}} [options]
   */
  constructor(collision, { body = PLAYER_BODY, rules = FOOTING, jump = new JumpMotion(), eyes = new EyeSmoother() } = {}) {
    this.collision = collision;
    this.body = body;
    this.rules = rules;
    this.motion = jump;
    this.eyes = eyes;
    /** Height of the surface the last jump started from (or the one stood on now). */
    this.base = 0;
    this._moved = { x: 0, z: 0, hitX: false, hitZ: false };
  }

  /** Feet height above the world ground. */
  get y() {
    return this.motion.height;
  }

  get grounded() {
    return this.motion.grounded;
  }

  /** How far the camera lags behind the true eye height right now (metres, negative after a step up). */
  get eyeLag() {
    return this.eyes.offset;
  }

  /** How high above the feet a step may reach this moment (less in the air, so a jump cannot climb too high). */
  get lift() {
    return Math.max(0, Math.min(this.rules.stepHeight, this.base + this.rules.maxClimb - this.motion.height));
  }

  /** Starts a jump from where the feet are. @returns {boolean} whether the jump started */
  jump() {
    return this.motion.jump();
  }

  /** Puts the feet on whatever is at (x, z), with no eye glide. */
  place(x, z) {
    const y = this.collision.supportAt(x, z, this.body.radius, 0, this.rules.stepHeight);
    this.motion.reset(y);
    this.base = y;
    this.eyes.reset();
  }

  /**
   * Walks the body from (x, z) by (dx, dz): low boxes in the way are stepped onto, others block.
   * @returns {{x: number, z: number, hitX: boolean, hitZ: boolean}} a reused object
   */
  move(x, z, dx, dz) {
    const { radius, height } = this.body;
    const feet = this.motion.height;
    const moved = this.collision.move(x, z, dx, dz, radius, feet, feet + height, this._moved, this.lift);
    const top = this.collision.supportAt(moved.x, moved.z, radius, feet, this.lift);
    if (top > feet) this._stepTo(top);
    return moved;
  }

  /** The vertical half of a frame at (x, z): stay down on small drops, fall off big ones, land, bump heads. */
  update(dt, x, z) {
    const { radius, height } = this.body;
    const motion = this.motion;
    const floor = this.collision.supportAt(x, z, radius, motion.height);
    const drop = motion.height - floor;
    if (motion.grounded && drop > 0 && drop <= this.rules.stepHeight) this._stepTo(floor); // the eyes glide down
    motion.floor = floor;
    const ceiling = this.collision.ceilingAt(x, z, radius, motion.height + height);
    motion.update(dt);
    if (ceiling !== Infinity) motion.bump(ceiling - height);
    if (motion.grounded) this.base = motion.height;
    this.eyes.update(dt);
  }

  _stepTo(height) {
    const delta = height - this.motion.height;
    this.motion.snapTo(height);
    this.base = height;
    this.eyes.jolt(delta);
  }
}
