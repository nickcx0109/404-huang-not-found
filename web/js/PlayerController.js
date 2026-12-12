import { PLAYER_BODY } from './player/PlayerBody.js';
import { clampPlayerPitch, PLAYER_MAX_PITCH_DEGREES } from './player/PlayerPitch.js';
import { Footing } from './player/Footing.js';
import { Stamina } from './player/Stamina.js';
import { MouseSpikeFilter } from './player/MouseSpikeFilter.js';
import { PointerLockRequest } from './player/PointerLockRequest.js';
import { SETTINGS_DEFAULTS } from './core/Settings.js';
import { PLAYER_SPEED, SPRINT_MIN_SPEED_SHARE } from './player/PlayerSpeed.js';

const DEGREES = Math.PI / 180;

// PlayerController: first-person walking. Pointer-lock mouse look + WASD,
// eye height 1.7 m, AABB collision against the level's CollisionWorld. Low boxes are stepped or
// jumped onto (Footing); sprinting costs Stamina and is refused while it is run dry.
const DEFAULTS = Object.freeze({
  rawInput: false, // ?raw=1: ask the browser for unadjusted mouse movement (see PointerLockRequest)
  ...PLAYER_BODY,
  walkSpeed: PLAYER_SPEED.walk,     // m/s
  sprintSpeed: PLAYER_SPEED.sprint, // m/s, hold Shift
  acceleration: 14, // how quickly velocity follows the keys (1/s)
  sensitivity: SETTINGS_DEFAULTS.sensitivity, // radians per pixel of mouse movement
  maxPitch: PLAYER_MAX_PITCH_DEGREES,
});

const KEY_BINDINGS = Object.freeze({
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'jump',
});

export class PlayerController {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {HTMLElement} domElement   element that takes the pointer lock
   * @param {CollisionWorld} collision
   * @param {object} [options] overrides for DEFAULTS
   */
  constructor(camera, domElement, collision, options) {
    this.camera = camera;
    this.pointerLock = new PointerLockRequest(domElement, document, {
      raw: Boolean(options?.rawInput),
      // Retries ran out: tell the owner the mouse is free so it shows the click-to-resume layer.
      onGiveUp: () => { if (!this.locked) this.onLockChange?.(false); },
      onRefused: info => window.__lockLog?.note('lockrefused', info),
    });
    this.mouseSpikes = new MouseSpikeFilter();
    this.collision = collision;
    this.options = Object.assign({}, DEFAULTS, options);

    this.x = 0;
    this.z = 0;
    this.yaw = 0;   // radians, 0 looks toward -Z, positive turns left
    this.pitch = 0; // radians, positive looks up
    this.velocityX = 0;
    this.velocityZ = 0;
    /** Keys only move the player while enabled (pointer locked). */
    this.enabled = false;
    /** While true the keys stop moving and jumping the player (set from the game, e.g. while healing). */
    this.rooted = false;
    this.speedMultiplier = 1;
    this.onLockChange = null;
    /** Where the feet stand: on the ground or on a box. Space jumps; low boxes are stepped or jumped onto. */
    this.footing = new Footing(collision, { body: this.options });
    /** Sprinting drains it; Shift does nothing while it is run dry (only when `limitSprint` is on). */
    this.stamina = new Stamina();
    /** Off in the plain walk-through; the game turns it on so running costs stamina. */
    this.limitSprint = false;
    /** True while the player really sprints this frame (Shift held, moving, and stamina left). */
    this.sprinting = false;
    /** Share of the usual mouse turning: below 1 while the view is zoomed in (ScopeView). */
    this.lookScale = 1;
    /** Something that changes the shown view after the usual one is set (DownedCamera); null shows it as is. */
    this.viewPose = null;
    this._shakePitch = 0;
    this._shakeYaw = 0;
    /** Called once each time the stamina runs dry (the gasp sound hangs on this). */
    this.onExhausted = null;

    this._keys = { forward: false, back: false, left: false, right: false, sprint: false, jump: false };
    this.camera.rotation.order = 'YXZ';

    this._onKeyDown = (e) => this._setKey(e, true);
    this._onKeyUp = (e) => this._setKey(e, false);
    this._onMouseMove = (e) => this._look(e.movementX ?? 0, e.movementY ?? 0);
    this._onLockChange = () => {
      this.mouseSpikes.reset();
      this.enabled = this.locked;
      if (!this.enabled) this._releaseKeys();
      if (this.onLockChange) this.onLockChange(this.enabled);
    };
    this._onBlur = () => {
      this.mouseSpikes.reset();
      this._releaseKeys();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', this._onLockChange);
  }

  /** Feet height above the world ground: 0 on the ground, more on top of a box or in a jump. */
  get y() {
    return this.footing.y;
  }

  get locked() {
    return this.pointerLock.locked;
  }

  requestLock() {
    if (!this.locked) return this.pointerLock.request();
  }

  /** Puts the player on a spawn point ({x, z, yaw in degrees}). */
  spawnAt(spawn) {
    this.x = spawn.x;
    this.z = spawn.z;
    this.yaw = (spawn.yaw || 0) * DEGREES;
    this.pitch = 0;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.footing.place(this.x, this.z);
    this.stamina.reset();
    this.sprinting = false;
    this._syncCamera();
  }

  /** Advances the simulation by dt seconds. */
  update(dt) {
    const o = this.options;
    const k = this._keys;
    const active = this.enabled && !this.rooted;

    let forward = active ? (k.forward ? 1 : 0) - (k.back ? 1 : 0) : 0;
    let strafe = active ? (k.right ? 1 : 0) - (k.left ? 1 : 0) : 0;
    const length = Math.hypot(forward, strafe);
    if (length > 1) {
      forward /= length;
      strafe /= length;
    }

    // Sprinting needs the key, a direction to go in, and some stamina; running dry drops back to a walk.
    this.sprinting = active && k.sprint && length > 0 && (!this.limitSprint || this.stamina.canSprint);
    const speed = (this.sprinting ? o.sprintSpeed : o.walkSpeed) * this.speedMultiplier;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // forward = (-sin, -cos), right = (cos, -sin) on the XZ plane
    const targetX = (-sin * forward + cos * strafe) * speed;
    const targetZ = (-cos * forward - sin * strafe) * speed;

    const blend = 1 - Math.exp(-o.acceleration * dt);
    this.velocityX += (targetX - this.velocityX) * blend;
    this.velocityZ += (targetZ - this.velocityZ) * blend;

    if (Math.abs(this.velocityX) > 1e-4 || Math.abs(this.velocityZ) > 1e-4) {
      const moved = this.footing.move(this.x, this.z, this.velocityX * dt, this.velocityZ * dt);
      this.x = moved.x;
      this.z = moved.z;
      if (moved.hitX) this.velocityX = 0;
      if (moved.hitZ) this.velocityZ = 0;
    }
    this.footing.update(dt, this.x, this.z);
    const running = this.sprinting && Math.hypot(this.velocityX, this.velocityZ) > o.walkSpeed * SPRINT_MIN_SPEED_SHARE;
    if (this.stamina.update(dt, running) && this.onExhausted) this.onExhausted();
    this._syncCamera();
  }

  /** Current view as a level bookmark (handy for authoring camera positions). */
  toBookmark(name) {
    const round = (n) => Math.round(n * 100) / 100;
    return {
      name: name || 'bookmark',
      pos: [round(this.x), this.options.eyeHeight, round(this.z)],
      yaw: Math.round(this.yaw / DEGREES * 10) / 10,
      pitch: Math.round(this.pitch / DEGREES * 10) / 10,
    };
  }

  observeSettings(settings) {
    this.options.sensitivity = settings.get('sensitivity');
    this.invertY = settings.get('invertY');
    this._settingsSubscriptions = [
      settings.onChange('sensitivity', value => { this.options.sensitivity = value; }),
      settings.onChange('invertY', value => { this.invertY = value; }),
    ];
  }

  dispose() {
    this.pointerLock.dispose();
    for (const unsubscribe of this._settingsSubscriptions ?? []) unsubscribe();
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }

  _setKey(event, down) {
    const action = KEY_BINDINGS[event.code];
    if (!action) return;
    if (action === 'jump' && down && !event.repeat && this.enabled && !this.rooted) this._jump();
    this._keys[action] = down;
    if (this.enabled) event.preventDefault();
  }

  _jump() {
    if (!this.footing.jump()) return;
    if (this.stamina.spendJump() && this.onExhausted) this.onExhausted();
  }

  _releaseKeys() {
    Object.keys(this._keys).forEach((key) => {
      this._keys[key] = false;
    });
  }

  _look(dx, dy) {
    if (!this.locked || !this.mouseSpikes.accept(dx, dy, performance.now())) return;
    const { released } = this.mouseSpikes;
    const turn = this.options.sensitivity * this.lookScale;
    this.nudge(-(dy + released.dy) * turn * (this.invertY ? -1 : 1), -(dx + released.dx) * turn);
  }

  /** Turns the player's aim (mouse look or weapon recoil). */
  nudge(pitch, yaw) {
    this.setLook(this.yaw + yaw, this.pitch + pitch);
  }

  setLook(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = clampPlayerPitch(pitch, this.options.maxPitch * DEGREES);
    this.viewPose?.limitLook(this);
  }

  setViewShake(pitch, yaw) {
    if (pitch === this._shakePitch && yaw === this._shakeYaw) return;
    this._shakePitch = pitch;
    this._shakeYaw = yaw;
    this._syncCamera();
  }

  _syncCamera() {
    this.camera.position.set(this.x, this.options.eyeHeight + this.footing.y + this.footing.eyeLag, this.z);
    const rotation = this.camera.rotation;
    rotation.set(this.pitch, this.yaw, 0);
    this.viewPose?.apply(this.camera, this);
    if (this._shakePitch || this._shakeYaw) {
      rotation.set(clampPlayerPitch(rotation.x + this._shakePitch), rotation.y + this._shakeYaw, rotation.z);
    }
  }
}
