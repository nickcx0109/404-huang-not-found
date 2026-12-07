import { Enemy } from './Enemy.js';
import { StateMachine } from '../core/StateMachine.js';
import { LineOfSight } from '../pickups/LineOfSight.js';
import { PouncerBrain } from './pouncer/PouncerBrain.js';
import { StalkState } from './pouncer/StalkState.js';
import { CrouchState } from './pouncer/CrouchState.js';
import { LeapState } from './pouncer/LeapState.js';
import { PinState } from './pouncer/PinState.js';
import { RecoverState } from './pouncer/RecoverState.js';
import { POUNCER_SETTINGS } from './pouncer/pouncerSettings.js';

/**
 * 撲擊者: a lean zombie that keeps its distance, crouches (the warning), leaps at a player and pins them to the
 * ground, clawing at them until a teammate shoots it off, they break free after a few seconds, or they are downed.
 * Its attack is a small State machine (`pouncer/`): stalk, crouch, leap, pin, recover. Everything is plain
 * simulation, so single player and the online server play it the same; the browser only draws its `pose`, its
 * `lift` in the air and where it stands (snapshots carry them).
 */
export class Pouncer extends Enemy {
  constructor(dependencies, settings = POUNCER_SETTINGS) {
    super(dependencies, { health: settings.health, speed: settings.speed, attackDamage: settings.pinDamage,
      brain: new PouncerBrain() });
    this.settings = settings;
    this.states = {
      stalk: new StalkState(settings), crouch: new CrouchState(settings), leap: new LeapState(settings),
      pin: new PinState(settings), recover: new RecoverState(settings),
    };
    /** The context every state gets: this zombie and the GameContext of the step being played. */
    this.link = { pouncer: this, game: null };
    this.machine = new StateMachine(this.link);
    this.chaseTarget = null;
    /** The player it holds down while pinning, otherwise null. */
    this.victim = null;
    /** The leap being flown: { dirX, dirZ, total, travelled } in metres. */
    this.flight = { dirX: 0, dirZ: 0, total: 0, travelled: 0 };
    /** Height above the ground while in the air; the picture only, hit boxes stay on the ground. */
    this.lift = 0;
    this.nextLeapAt = 0;
    this._sight = null;
  }

  /**
   * What the picture shows now: '' while walking, else 'crouch', 'leap', 'pin' or 'recover' (sent in snapshots).
   * An online stand-in has no machine; it carries the last `snapshotPose` it was sent instead.
   */
  get pose() { return this.machine?.current?.pose ?? this.snapshotPose ?? ''; }

  /** It laughs only while it roams (stalk, pose ''), never while crouching, leaping, pinning or recovering. */
  canGroan() {
    return this.pose === '';
  }

  activate(id, spawn, ctx) {
    super.activate(id, spawn, ctx);
    this.chaseTarget = null;
    this.victim = null;
    this.lift = 0;
    this.link.game = ctx;
    // Not at the very first step: it has to find someone first.
    this.nextLeapAt = ctx.time + 1;
    this.machine.change(null);
    this.machine.change(this.states.stalk);
  }

  update(dt, ctx) {
    if (!this.active || !this.damageable.alive) return;
    if (this.guard?.holds(this, ctx)) return;
    this.link.game = ctx;
    const state = this.machine.current;
    if (this.stagger.active && state?.yieldsToStagger) {
      this.reel(dt, ctx);
      state.onStaggered(this.link);
    } else this.brain.update(this, dt, ctx);
    this.syncView();
  }

  /** Asks the machine for another phase by name ('stalk', 'crouch', 'leap', 'pin', 'recover'). */
  go(name) {
    this.machine.change(this.states[name]);
  }

  distanceTo(target) {
    return Math.hypot(target.position.x - this.position.x, target.position.z - this.position.z);
  }

  /** Whether nothing stands between this zombie and `target` (chest-height line). */
  sees(target, ctx) {
    this._sight ??= new LineOfSight(ctx.collision);
    return this._sight.clear(this, target);
  }

  /**
   * Moves by (dx, dz) metres, stopped by walls; returns how far it really went. `lift` lets it step over low
   * climbable boxes, as the leap does.
   */
  slide(dx, dz, ctx, lift = 0) {
    const position = this.position;
    ctx.collision.move(position.x, position.z, dx, dz, this.radius, position.y, position.y + this.height, this._movement, lift);
    const moved = Math.hypot(this._movement.x - position.x, this._movement.z - position.z);
    position.x = this._movement.x;
    position.z = this._movement.z;
    return moved;
  }

  /** One step of backing away from `target`; false when a wall stops it (it is cornered). */
  retreatFrom(target, dt, ctx) {
    const away = this.distanceTo(target) || 1;
    const step = this.speed * dt;
    const dx = (this.position.x - target.position.x) / away * step;
    const dz = (this.position.z - target.position.z) / away * step;
    return this.slide(dx, dz, ctx) > step * 0.3;
  }

  /** Fixes the line of the leap: straight at where `target` stands now, a little beyond them. */
  aimLeap(target) {
    const dx = target.position.x - this.position.x;
    const dz = target.position.z - this.position.z;
    const distance = Math.hypot(dx, dz) || 1;
    const flight = this.flight;
    flight.dirX = dx / distance;
    flight.dirZ = dz / distance;
    flight.total = Math.min(distance + 0.6, this.settings.leapMax + 1.5);
    flight.travelled = 0;
  }

  /** The first standing player the zombie touches in the air and manages to pin, or null. */
  catchWithin(ctx) {
    const { catchReach, escapeSeconds, graceSeconds } = this.settings;
    for (const player of ctx.players) {
      if (!player.damageable.alive || player.downed || player.pinned) continue;
      if (!this.reach.allows(this.position.y, player.position.y ?? 0)) continue;
      const near = this.radius + (player.body?.radius ?? 0.35) + catchReach;
      if (this.distanceTo(player) > near) continue;
      if (player.pinBy(this, ctx.time, escapeSeconds, graceSeconds)) return player;
    }
    return null;
  }

  /** Lands on `victim`: stands just behind them, on the side it came from. */
  settleOn(victim, ctx) {
    this.position.x = victim.position.x;
    this.position.z = victim.position.z;
    this.slide(-this.flight.dirX * 0.6, -this.flight.dirZ * 0.6, ctx);
  }

  /** Thrown off a victim: lands `throwBack` metres away from them. */
  throwBackFrom(victim, ctx) {
    let dx = this.position.x - victim.position.x;
    let dz = this.position.z - victim.position.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) { dx = -this.flight.dirX; dz = -this.flight.dirZ; } else { dx /= length; dz /= length; }
    this.slide(dx * this.settings.throwBack, dz * this.settings.throwBack, ctx);
  }

  deactivate() {
    this.machine.change(null);
    this.victim = null;
    this.lift = 0;
    super.deactivate();
  }
}
