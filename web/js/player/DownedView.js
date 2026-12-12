import { PLAYER_BODY } from './PlayerBody.js';
import { clampPlayerPitch, PLAYER_MAX_PITCH_DEGREES } from './PlayerPitch.js';

const DEGREES = Math.PI / 180;
// Degrees the mouse may still turn the view while lying down. Tight ranges (20 / 8) felt like a lost mouse
// capture, so the player can look around at least a quarter turn each way and a good way up and down.
const DOWNED_YAW_RANGE = 90;
const DOWNED_PITCH_RANGE = 25;
// The view lies at lookUp +- pitchRange, and the camera pitch is capped at PLAYER_MAX_PITCH_DEGREES: lookUp leaves
// room for the whole pitchRange, so no part of the mouse's range is swallowed by the cap (a dead zone feels like a lost mouse).
const DOWNED_LOOK_UP = PLAYER_MAX_PITCH_DEGREES - DOWNED_PITCH_RANGE;

/**
 * How the local player's own view lies on the floor while downed: on going down the eye sinks to near
 * the ground and the view tips up towards the ceiling (with a slight roll, the head turned to one side);
 * on getting back up it glides back to the standing view. While down, looking around is held to a limited
 * range around where the player fell (a quarter turn each way), so the yaw they get up with stays near the one they went down with.
 * Pure numbers, no DOM, no three.js: DownedCamera applies the result to the camera.
 */
export class DownedView {
  /**
   * @param {{eyeHeight?: number, lyingEye?: number, lookUp?: number, roll?: number, yawRange?: number,
   *   pitchRange?: number, fall?: number, rise?: number}} [options]
   *   eyeHeight: standing eye above the feet (m); lyingEye: eye above the feet when down (m);
   *   lookUp, roll, yawRange, pitchRange: degrees; fall, rise: seconds to go down and to get back up
   */
  constructor({ eyeHeight = 1.7, lyingEye = PLAYER_BODY.lyingEyeHeight, roll = 9, yawRange = DOWNED_YAW_RANGE, pitchRange = DOWNED_PITCH_RANGE,
    lookUp = DOWNED_LOOK_UP,
    fall = 0.6, rise = 0.8 } = {}) {
    if (!(fall > 0) || !(rise > 0)) throw new RangeError('Invalid downed view timing');
    if (!(lyingEye >= 0) || !(eyeHeight >= lyingEye)) throw new RangeError('Invalid downed eye height');
    this.drop = eyeHeight - lyingEye;
    this._lookUpDegrees = lookUp;
    this.lookUp = lookUp * DEGREES;
    this.roll = roll * DEGREES;
    this.defaultRange = { yawRange, pitchRange };
    this._useRange(yawRange, pitchRange);
    this.fall = fall;
    this.rise = rise;
    /** 0 standing, 1 lying; moves linearly, `amount` is the eased value. */
    this.progress = 0;
    this.downed = false;
    /** Where the look was when the player went down; null while standing. */
    this.anchor = null;
    this._pose = { drop: 0, pitch: 0, yaw: 0, roll: 0 };
    this._shown = { yaw: 0, pitch: 0 };
  }

  /** Sets how far (degrees) the look may turn around the anchor while lying; the yaw may be Infinity (turn all the way round). */
  _useRange(yawDeg, pitchDeg) {
    this.yawRange = yawDeg * DEGREES;
    // Never more than the cap leaves above lookUp, so every degree of the range shows on screen.
    this.pitchRange = Math.min(pitchDeg, Math.max(0, PLAYER_MAX_PITCH_DEGREES - this._lookUpDegrees)) * DEGREES;
    this._range = { yawRange: yawDeg, pitchRange: pitchDeg };
  }

  /** 0 standing .. 1 lying, eased in and out. */
  get amount() {
    const t = this.progress;
    return t * t * (3 - 2 * t);
  }

  /** Whether the view differs from the standing one at all. */
  get active() {
    return this.progress > 0;
  }

  /**
   * @param {number} dt  seconds
   * @param {boolean} downed  whether the view should lie now
   * @param {{pitch: number, yaw: number}} look
   * @param {{yawRange: number, pitchRange: number}|null} [range]  degrees the look may turn while lying; null = the default
   */
  update(dt, downed, look, range = null) {
    const { yawRange, pitchRange } = range ?? this.defaultRange;
    // A new fall (even one while still getting up from the last) is held around where the player looks now.
    if (downed && !this.downed) {
      this.anchor = { pitch: look.pitch, yaw: look.yaw };
      this._useRange(yawRange, pitchRange);
    } else if (downed && (yawRange !== this._range.yawRange || pitchRange !== this._range.pitchRange)) {
      // Already lying and the range changed (the pin ended in a fall): re-anchor the yaw where it is, so it is not pulled back.
      this._useRange(yawRange, pitchRange);
      this.anchor.yaw = look.yaw;
    }
    this.downed = Boolean(downed);
    if (this.downed) this.progress = Math.min(1, this.progress + dt / this.fall);
    else this.progress = Math.max(0, this.progress - dt / this.rise);
    if (!this.downed && this.progress === 0) this.anchor = null;
  }

  /**
   * Holds the look ({pitch, yaw} in radians, changed in place) near where the player went down, only
   * while downed; standing (and getting up) it is left alone.
   */
  limitLook(look) {
    if (!this.downed) return look;
    look.yaw = clamp(look.yaw, this.anchor.yaw - this.yawRange, this.anchor.yaw + this.yawRange);
    look.pitch = clamp(look.pitch, this.anchor.pitch - this.pitchRange, this.anchor.pitch + this.pitchRange);
    return look;
  }

  /**
   * The view for a look ({pitch, yaw}): `drop` metres to lower the eye, and the pitch, yaw and roll to
   * show (radians). Standing it is the look itself; lying it looks up, nudged by the small look range.
   * @returns {{drop: number, pitch: number, yaw: number, roll: number}} (reused object)
   */
  pose(look) {
    const a = this.amount;
    const base = this.anchor ? this.anchor.pitch : look.pitch;
    const pose = this._pose;
    pose.drop = a * this.drop;
    pose.pitch = clampPlayerPitch(look.pitch + a * (this.lookUp - base));
    pose.yaw = look.yaw;
    pose.roll = a * this.roll;
    return pose;
  }

  /**
   * Where the crosshair points: the yaw and pitch (radians) of `pose(look)`, without roll or the lowered eye.
   * @returns {{yaw: number, pitch: number}} (reused object)
   */
  shownLook(look) {
    const pose = this.pose(look);
    this._shown.yaw = pose.yaw;
    this._shown.pitch = pose.pitch;
    return this._shown;
  }

  /** Back to standing at once (a new run). */
  reset() {
    this.progress = 0;
    this.downed = false;
    this.anchor = null;
    this._useRange(this.defaultRange.yawRange, this.defaultRange.pitchRange);
  }
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}
