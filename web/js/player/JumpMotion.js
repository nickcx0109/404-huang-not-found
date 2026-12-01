/**
 * Vertical part of the player's movement: a jump from the ground and the fall back to it.
 * `height` is the feet height above the world ground (0 when standing on the ground, more on top of a
 * box); `floor` is the height of whatever is under the feet, set by Footing every frame.
 * Pure numbers, no input or DOM.
 */
export class JumpMotion {
  constructor({ jumpSpeed = 4.6, gravity = 13 } = {}) {
    if (!(jumpSpeed > 0) || !(gravity > 0)) throw new RangeError('Invalid jump settings');
    this.jumpSpeed = jumpSpeed;
    this.gravity = gravity;
    this.height = 0;
    this.velocity = 0;
    this.floor = 0;
  }

  get grounded() {
    return this.height <= this.floor && this.velocity <= 0;
  }

  /** Highest the feet get above where the jump starts (v² / 2g, about 0.81 m for the shipped numbers). */
  get apex() {
    return (this.jumpSpeed * this.jumpSpeed) / (2 * this.gravity);
  }

  /** Starts a jump; does nothing in the air. @returns {boolean} whether the jump started */
  jump() {
    if (!this.grounded) return false;
    this.velocity = this.jumpSpeed;
    return true;
  }

  update(dt) {
    if (this.grounded) {
      this.height = this.floor;
      return;
    }
    this.velocity -= this.gravity * dt;
    this.height += this.velocity * dt;
    if (this.height <= this.floor && this.velocity <= 0) {
      this.height = this.floor;
      this.velocity = 0;
    }
  }

  /** Puts the feet on a surface at `height` at once (a step up or down); a rise is stopped. */
  snapTo(height) {
    this.height = height;
    this.floor = height;
    this.velocity = Math.min(this.velocity, 0);
  }

  /** The head hit something: the feet may not rise above `height`, and the rise stops. */
  bump(height) {
    if (this.height <= height) return false;
    this.height = height;
    this.velocity = Math.min(this.velocity, 0);
    return true;
  }

  reset(height = 0) {
    this.height = height;
    this.floor = height;
    this.velocity = 0;
  }
}
