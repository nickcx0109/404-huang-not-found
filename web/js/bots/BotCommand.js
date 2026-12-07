/** sin 22.5°: a wanted direction this far off an axis also presses the key of that axis (8 directions). */
const KEY_THRESHOLD = Math.sin(Math.PI / 8);

/**
 * What a bot presses during one step, in the same terms as a person at the keyboard and mouse (G50):
 * WASD, Shift, the view (yaw, pitch), the left and right button, R, E and a number key. A seat turns it into
 * the same `input` and `action` messages a browser sends (BotSeat).
 */
export class BotCommand {
  constructor() {
    this.reset();
    this.yaw = 0;
    this.pitch = 0;
  }

  /** Lets go of every key and button (the view stays where it is). */
  reset() {
    this.forward = false;
    this.back = false;
    this.left = false;
    this.right = false;
    this.sprint = false;
    /** Left button held this step (a semi-automatic weapon fires on the press, see BotSeat). */
    this.fire = false;
    this.secondary = false;
    this.reload = false;
    /** E pressed this step. */
    this.interact = false;
    /** Revive key held this step. */
    this.revive = false;
    /** Number key: slot index to switch to, or null. */
    this.switchTo = null;
    return this;
  }

  get moving() {
    return this.forward || this.back || this.left || this.right;
  }

  /**
   * Presses the movement keys that walk toward world direction (dx, dz) while looking along `yaw`
   * (yaw 0 looks toward −Z). A zero direction lets go of all four.
   */
  moveWorld(dx, dz, yaw) {
    this.forward = this.back = this.left = this.right = false;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return this;
    const x = dx / length;
    const z = dz / length;
    const ahead = -Math.sin(yaw) * x - Math.cos(yaw) * z;
    const side = Math.cos(yaw) * x - Math.sin(yaw) * z;
    this.forward = ahead > KEY_THRESHOLD;
    this.back = ahead < -KEY_THRESHOLD;
    this.right = side > KEY_THRESHOLD;
    this.left = side < -KEY_THRESHOLD;
    return this;
  }

  /** The world direction (unit, or zero) the pressed keys walk while looking along `yaw`. */
  worldDirection(yaw) {
    const ahead = (this.forward ? 1 : 0) - (this.back ? 1 : 0);
    const side = (this.right ? 1 : 0) - (this.left ? 1 : 0);
    const length = Math.hypot(ahead, side);
    if (length === 0) return { x: 0, z: 0 };
    const x = (-Math.sin(yaw) * ahead + Math.cos(yaw) * side) / length;
    const z = (-Math.cos(yaw) * ahead - Math.sin(yaw) * side) / length;
    return { x, z };
  }
}
