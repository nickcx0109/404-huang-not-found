/** Shared by the server (SessionRoomGame) and single-player AI seats (G70). */
import { PLAYER_BODY } from '../player/PlayerBody.js';
import { writeAimDirection } from '../player/AimDirection.js';
import { clampPlayerPitch } from '../player/PlayerPitch.js';
import { PLAYER_SPEED } from '../player/PlayerSpeed.js';
import { Stamina, STAMINA } from '../player/Stamina.js';
import { MoveBudget } from './MoveBudget.js';
import { FeetCheck } from './FeetCheck.js';

/**
 * How far a browser's reported moves may run ahead of the fastest legal walk (docs/tech/NETWORK.md, 手感 1):
 * speed × time × factor, plus a slack pool of `slack` metres that refills in `slackRefillSeconds`.
 */
export const MOVE_TOLERANCE = Object.freeze({ factor: 1.5, slack: 0.5, slackRefillSeconds: 1 });
/**
 * How loosely a move is judged, by what the player may do right now. A sprint gets the full tolerance above;
 * walking gets less because walking speed is a good deal under sprint speed; and a player who ran out of
 * breath gets almost none and can keep only a short bank, so claiming "sprint" at 7 m/s while the bar is
 * empty is cut back within a second instead of living off a full bank.
 */
export const PACES = Object.freeze({
  sprint: Object.freeze({ speed: 'sprint', factor: 1.5, bankSeconds: 1 }),
  walk: Object.freeze({ speed: 'walk', factor: 1.2, bankSeconds: 1 }),
  winded: Object.freeze({ speed: 'walk', factor: 1, bankSeconds: 0.3 }),
});
/**
 * Seconds of sprinting the server's stamina holds above the browser's full bar, so network delay never cuts
 * a legit sprint short.
 */
export const SPRINT_GRACE_SECONDS = 0.5;
/** Longest gap between two inputs that still earns movement; a stalled client cannot bank minutes of walking. */
export const MAX_INPUT_GAP_SECONDS = 1;
export { PLAYER_MAX_PITCH as MAX_PITCH } from '../player/PlayerPitch.js';

/** Outcome of RemoteController#accept. */
export const InputResult = Object.freeze({
  /** seq was not newer than the last one; nothing changed. */
  STALE: 'stale',
  /** The reported position was taken as is. */
  MOVED: 'moved',
  /** The position was shortened or slid along a wall; the snapshot carries the server's position. */
  CLAMPED: 'clamped',
  /** The player may not walk now (downed, rooted item, not playing); only the view turned. */
  ROOTED: 'rooted',
});

/**
 * A player driven by network `input` messages (docs/tech/GAMEPLAY.md, G8d 遠端控制器契約).
 * Plain data the GameSession reads like the browser's PlayerController: feet position x, y, z,
 * view yaw/pitch in radians (yaw 0 looks toward −Z, positive pitch looks up) and the writable
 * speedMultiplier. The browser computes its own movement; this class only checks it: distance (walking
 * speed, or sprint speed while the server's own Stamina allows sprinting) and feet height (FeetCheck).
 */
export class RemoteController {
  /**
   * @param {{x: number, z: number, y?: number, yaw?: number}} spawn  yaw in radians
   * @param {{now?: number, body?: object, speed?: number, walkSpeed?: number}} [options]  now: server ms the player appears
   */
  constructor(spawn, { now = 0, body = PLAYER_BODY, speed = PLAYER_SPEED.sprint, walkSpeed = PLAYER_SPEED.walk } = {}) {
    this.x = spawn.x;
    this.y = spawn.y ?? 0;
    this.z = spawn.z;
    this.yaw = spawn.yaw ?? 0;
    this.pitch = 0;
    this.speedMultiplier = 1;
    this.body = body;
    this.speed = speed;
    this.walkSpeed = walkSpeed;
    /** The same stamina the browser runs, with a little extra for network delay. */
    this.stamina = new Stamina(STAMINA, { grace: SPRINT_GRACE_SECONDS });
    /** Rest time still to pay out; below 0 while inputs have run ahead of the clock (see _spendStamina). */
    this._restOwed = 0;
    this.feet = new FeetCheck({ body });
    this.feet.reset(this.y);
    /** Last input seq processed (the snapshot's `ack`); -1 before the first. */
    this.ack = -1;
    this.lastInputAt = now;
    /** Metres this player may still walk; refilled by server time, not by messages. */
    this.budget = new MoveBudget({ ...MOVE_TOLERANCE, bankSeconds: MAX_INPUT_GAP_SECONDS });
    this.session = null;
    this.playerId = null;
    this._moved = { x: 0, z: 0, hitX: false, hitZ: false };
  }

  /** Connects the controller to the session that owns its player, once the session exists. */
  attach(session, playerId) {
    this.session = session;
    this.playerId = playerId;
    return this;
  }

  /** The pace the next input is judged by: a claimed sprint needs stamina; without it the player walks, or is winded. */
  paceFor(sprintClaimed) {
    if (this.stamina.canSprint) return sprintClaimed ? PACES.sprint : PACES.walk;
    return PACES.winded;
  }

  /** Metres per second a move at `pace` may cover (× speedMultiplier). */
  rateAt(pace) {
    return (pace.speed === 'sprint' ? this.speed : this.walkSpeed) * this.speedMultiplier;
  }

  /**
   * Furthest legal move for the next input if it arrives `seconds` after the last one: what the
   * budget holds then (at most rate × bank × factor earned by time, plus up to 0.5 m slack).
   * `sprint` asks about an input that claims to sprint; it counts only while the stamina allows it.
   */
  allowance(seconds, sprint = false) {
    const pace = this.paceFor(sprint);
    return this.budget.peek(this.rateAt(pace), seconds, pace);
  }

  get rooted() {
    return !this.session || !this.session.canMove || this.session.isRooted(this.playerId);
  }

  /**
   * Takes one validated `input` message received at server time `now` (ms).
   * @returns {string} an InputResult value
   */
  accept(input, now) {
    if (input.seq <= this.ack) return InputResult.STALE;
    this.ack = input.seq;
    const seconds = Math.min(Math.max((now - this.lastInputAt) / 1000, 0), MAX_INPUT_GAP_SECONDS);
    this.lastInputAt = now;
    // Sprint speed needs the flag and some stamina; without either the move is held to walking speed.
    const pace = this.paceFor(input.sprint === true);
    const limit = this.budget.refill(this.rateAt(pace), seconds, pace);
    this.yaw = input.yaw;
    this.pitch = clampPlayerPitch(input.pitch);
    if (this.rooted) {
      this.stamina.update(seconds, false);
      this._dropToSupport();
      return InputResult.ROOTED;
    }

    const collision = this.session.context.collision;
    let dx = input.x - this.x;
    let dz = input.z - this.z;
    const distance = Math.hypot(dx, dz);
    if (distance > limit) {
      dx *= limit / distance;
      dz *= limit / distance;
    }
    // The body walks at the height the feet check allows, so a box too tall to climb still blocks. While
    // falling it walks at the height it fell from: its old spot, over a box edge, is not inside the box.
    let y = this.feet.prepare(collision, this.x + dx, this.z + dz, input.y);
    const walk = height => collision.move(this.x, this.z, dx, dz, this.body.radius, Math.max(height, this.y), Math.max(height, this.y) + this.body.height, this._moved);
    let moved = walk(y);
    const verdict = this.feet.settle(collision, moved.x, moved.z, y, seconds);
    if (verdict.y !== y) {
      y = verdict.y;
      moved = walk(y);
    }
    const walked = Math.hypot(moved.x - this.x, moved.z - this.z);
    this.budget.spend(walked);
    this.x = moved.x;
    this.z = moved.z;
    this.y = y;
    this._spendStamina(pace, walked, seconds, verdict.jumped);
    const exact = Math.abs(moved.x - input.x) < 1e-6 && Math.abs(moved.z - input.z) < 1e-6 && Math.abs(y - input.y) < 1e-6;
    return exact ? InputResult.MOVED : InputResult.CLAMPED;
  }

  /**
   * A rooted body does not move sideways, but it does not hang in the air either: someone downed in mid-jump
   * comes down onto the floor or the box under them at once (before, the server kept the height of the jump, and
   * everyone saw them hovering until they were revived).
   */
  _dropToSupport() {
    const collision = this.session?.context?.collision;
    if (!collision) return;
    const floor = collision.supportAt(this.x, this.z, this.body.radius, this.y, 0);
    if (floor >= this.y) return;
    this.y = floor;
    this.feet.reset(floor);
  }

  /**
   * Sprinting costs stamina by the distance covered at sprint speed (so message timing cannot dodge it);
   * the rest of the time is rest, and a jump takes its share. Rest is kept as a running balance: inputs
   * arrive with jitter, so a steady sprint looks like a sliver of rest in one input and a sprint longer than
   * the time that passed in the next. With a bar that refills the moment sprint stops, refilling every sliver
   * while ignoring the overruns would add up to free sprint time, so an overrun is paid back from later rest.
   */
  _spendStamina(pace, walked, seconds, jumped) {
    const sprintSeconds = pace === PACES.sprint ? walked / this.rateAt(pace) : 0;
    this.stamina.update(sprintSeconds, true);
    this._restOwed = Math.max(this._restOwed + seconds - sprintSeconds, -MAX_INPUT_GAP_SECONDS);
    if (this._restOwed > 0) {
      this.stamina.update(this._restOwed, false);
      this._restOwed = 0;
    }
    if (jumped) this.stamina.spendJump();
  }

  /**
   * A new connection took this player over (a rejoin): its first input seq may be lower than the
   * old ack, so the ack starts again, and the quiet time while away earns no extra walking.
   */
  resume(now) {
    this.ack = -1;
    this.lastInputAt = now;
    this._restOwed = 0;
    this.feet.reset(this.y);
  }

  /**
   * Writes this player's view ray into `aim` ({origin, direction}), from the eyes along yaw/pitch.
   * `eyeHeight`: eye above the feet (m), standing by default; the player's own lower one when lying.
   */
  aimInto(aim, eyeHeight = this.body.eyeHeight) {
    aim.origin.x = this.x;
    aim.origin.y = this.y + eyeHeight;
    aim.origin.z = this.z;
    writeAimDirection(aim.direction, this.yaw, this.pitch);
    return aim;
  }
}
