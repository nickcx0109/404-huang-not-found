import { clampPlayerPitch } from '../player/PlayerPitch.js';

/** Smallest signed difference a − b between two angles, in (−π, π]. */
export function angleDelta(a, b) {
  let delta = (a - b) % (2 * Math.PI);
  if (delta > Math.PI) delta -= 2 * Math.PI;
  if (delta <= -Math.PI) delta += 2 * Math.PI;
  return delta;
}

/** Yaw that looks from `from` toward `to` ({x, z}); yaw 0 looks toward −Z (RemoteController). */
export function yawToward(from, to) {
  return Math.atan2(from.x - to.x, from.z - to.z);
}

/** Pitch from eyes at height `eyeY` toward a point at height `y`, `distance` metres away on the ground. */
export function pitchToward(eyeY, y, distance) {
  return Math.atan2(y - eyeY, Math.max(distance, 1e-6));
}

export { PLAYER_MAX_PITCH as MAX_PITCH } from '../player/PlayerPitch.js';

/**
 * The bot's hand on the mouse (G50): the view turns toward where the bot wants to look, but never faster
 * than the skill's turn rate, so a zombie behind takes a real moment to face.
 */
export class AimMotor {
  constructor(turnRate, { yaw = 0, pitch = 0 } = {}) {
    if (!(turnRate > 0)) throw new RangeError('Invalid turn rate');
    this.turnRate = turnRate;
    this.yaw = yaw;
    this.pitch = pitch;
    this.wantYaw = yaw;
    this.wantPitch = pitch;
  }

  /** Where the bot wants the crosshair. */
  lookAt(yaw, pitch = 0) {
    this.wantYaw = yaw;
    this.wantPitch = clampPlayerPitch(pitch);
  }

  /** Turns for `dt` seconds toward the wanted view. */
  update(dt) {
    const step = this.turnRate * dt;
    const dy = angleDelta(this.wantYaw, this.yaw);
    this.yaw = angleDelta(this.yaw + Math.max(-step, Math.min(step, dy)), 0);
    const dp = this.wantPitch - this.pitch;
    this.pitch += Math.max(-step, Math.min(step, dp));
  }

  /** Radians still to turn before the crosshair is where it is wanted. */
  get offTarget() {
    return Math.hypot(angleDelta(this.wantYaw, this.yaw), this.wantPitch - this.pitch);
  }

  /** True when the crosshair is within `tolerance` radians of where it is wanted. */
  settled(tolerance) {
    return this.offTarget <= tolerance;
  }
}
