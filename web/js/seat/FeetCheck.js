/** Shared by the server (SessionRoomGame) and single-player AI seats (G70). */
import { FOOTING } from '../player/Footing.js';
import { JumpMotion } from '../player/JumpMotion.js';
import { PLAYER_BODY } from '../player/PlayerBody.js';

/** Seconds after the feet went off an edge in which a report going up still counts as a jump from that edge. */
export const EDGE_GRACE_SECONDS = 0.1;

/** Metres of slack the server gives a reported height (coordinates arrive rounded to 2 decimals). */
export const FEET_TOLERANCE = Object.freeze({
  /** Feet this close to a surface count as standing on it. */
  ground: 0.02,
  /** How far above the jump arc a height may be: the first airborne input comes up to a few frames after take-off. */
  air: 0.3,
});

/**
 * Checks the feet height a browser reports, with the same rules its Footing plays by (docs/tech/NETWORK.md).
 * Standing on a box is fine; so is a step onto a low one; a jump may reach `base + maxClimb` and must follow
 * its arc, so hovering is cut short. The caller moves the body at the height this class allows, which is how
 * a box too tall to climb still blocks. No three.js: the server runs it.
 */
export class FeetCheck {
  constructor({ body = PLAYER_BODY, rules = FOOTING, jump = new JumpMotion() } = {}) {
    this.body = body;
    this.rules = rules;
    this.jumpSpeed = jump.jumpSpeed;
    this.gravity = jump.gravity;
    this.reset();
  }

  /** Back on the ground at `y` (spawn, rejoin). */
  reset(y = 0) {
    /** Height of the surface the feet last stood on. */
    this.base = y;
    /** Last height this check allowed. */
    this.y = y;
    /** Seconds in the air since the feet left the surface, or null while standing. */
    this.airTime = null;
    /** Whether the feet left the surface going up (a jump) rather than the surface going away (a fall). */
    this.rising = false;
    /** Height the feet left the surface from. */
    this.fallFrom = y;
  }

  /**
   * The height to walk the body at for a reported pose: at least the ground, at most what a jump from the
   * current surface reaches, and snapped up onto a surface the report is a hair below.
   */
  prepare(collision, x, z, reported) {
    const top = this.base + this.rules.maxClimb + FEET_TOLERANCE.ground;
    const y = Math.min(Math.max(reported, 0), top);
    return Math.max(y, collision.supportAt(x, z, this.body.radius, y + FEET_TOLERANCE.ground, 0));
  }

  /**
   * Takes the pose after the body moved at height `y` to (x, z) over `seconds`.
   * @returns {{y: number, jumped: boolean}} the height to keep, and whether this input started a jump
   */
  settle(collision, x, z, y, seconds) {
    const floor = collision.supportAt(x, z, this.body.radius, y, 0);
    if (y - floor <= FEET_TOLERANCE.ground) {
      this.airTime = null;
      this.base = floor;
      this.y = y;
      return { y, jumped: false };
    }
    const wasAirborne = this.airTime !== null;
    this.airTime = wasAirborne ? this.airTime + seconds : 0;

    // Leaving the surface higher than it was is a jump and gets the jump's arc. Leaving it at the same height
    // means the surface went away under the feet (walking off a box): that is a fall from where they stood,
    // with no jump speed. Before, a fall got the jump's arc too, so a body still reporting the box height
    // walked on air for most of a second (an AI seat always does; a modified browser could).
    let leftGoingUp = false;
    if (!wasAirborne) {
      this.rising = y > this.y + FEET_TOLERANCE.ground;
      this.fallFrom = this.y;
      leftGoingUp = this.rising;
    } else if (!this.rising && this.airTime <= EDGE_GRACE_SECONDS && y > this.fallFrom + FEET_TOLERANCE.ground) {
      // A jump from the very edge, where the server already found no box under the (rounded) position a moment
      // before the browser did: the jump's arc, from the edge, from now.
      this.rising = true;
      this.base = this.fallFrom;
      this.airTime = 0;
      leftGoingUp = true;
    }
    const time = this.airTime;
    const arc = this.rising
      ? this.base + this.jumpSpeed * time - 0.5 * this.gravity * time * time + FEET_TOLERANCE.air
      : this.fallFrom - 0.5 * this.gravity * time * time + FEET_TOLERANCE.air;
    const allowed = Math.max(floor, Math.min(y, arc));
    const jumped = leftGoingUp && allowed > this.fallFrom + FEET_TOLERANCE.ground;
    this.y = allowed;
    return { y: allowed, jumped };
  }
}
