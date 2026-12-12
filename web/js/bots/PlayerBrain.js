import { StateMachine } from '../core/StateMachine.js';
import { AimMotor, yawToward } from './AimMotor.js';
import { Awareness } from './Awareness.js';
import { BotCommand } from './BotCommand.js';
import { Loadout } from './Loadout.js';
import { WeaponChoiceReflex, ReloadReflex } from './Reflexes.js';
import { BoardBehaviour } from './behaviours/BoardBehaviour.js';
import { HealBehaviour } from './behaviours/HealBehaviour.js';
import { EngageBehaviour } from './behaviours/EngageBehaviour.js';
import { InvestigateBehaviour } from './behaviours/InvestigateBehaviour.js';
import { LootBehaviour } from './behaviours/LootBehaviour.js';
import { AdvanceBehaviour } from './behaviours/AdvanceBehaviour.js';

/**
 * A simulated player (G50): looks at the world only through Perception, reacts only after its SkillProfile's
 * reaction time, turns no faster than its turn rate, and answers every step with a BotCommand — the keys and
 * mouse a person would press. It never touches the game: a BotSeat sends the command as the same `input` and
 * `action` messages a browser sends, so the server checks it like anyone else's.
 *
 * What it does is a small state machine of BotBehaviour states, asked in priority order (board, heal,
 * engage, investigate, loot, advance); Reflexes (best weapon, reload) run after whichever is current.
 *
 * `view` is what the player's own screen shows (SessionSeatView): own pose, health, stamina and weapons,
 * the enemies and items to filter through Perception, and the game clock.
 */
export class PlayerBrain {
  /**
   * @param {object} options
   * @param {import('./SkillProfile.js').SkillProfile} options.skill
   * @param {import('./Perception.js').Perception} options.perception
   * @param {import('./Navigator.js').Navigator} options.navigator
   * @param {import('./LevelGoals.js').LevelGoal} options.goal
   * @param {() => number} [options.random]
   * @param {Array} [options.behaviours]  BotBehaviour states, highest priority first
   * @param {Array} [options.reflexes]
   * @param {number} [options.thinkSeconds]  how often the eyes take in the scene (10 a second by default)
   */
  constructor({
    skill, perception, navigator, goal, random = Math.random,
    behaviours = PlayerBrain.standardBehaviours(), reflexes = PlayerBrain.standardReflexes(), thinkSeconds = 0.1,
  }) {
    this.skill = skill;
    this.perception = perception;
    this.navigator = navigator;
    this.goal = goal;
    this.random = random;
    this.behaviours = behaviours;
    this.reflexes = reflexes;
    this.thinkSeconds = thinkSeconds;
    this.awareness = new Awareness(skill, random);
    this.aim = new AimMotor(skill.turnRate);
    this.command = new BotCommand();
    this.machine = new StateMachine(this);
    /** Items seen on the ground: id → { id, kind, x, z, radius, weapon, crate }. */
    this.knownItems = new Map();
    this.time = 0;
    this.self = null;
    this.loadout = new Loadout(null);
    this.sprinting = false;
    /** `(contact) => boolean`: zombies it refuses are not shot at (EngageBehaviour). null: shoot the nearest. */
    this.targetFilter = null;
    /** `(target) => boolean`: asked just before pulling the trigger, with the view as it points now. null: always. */
    this.aimGuard = null;
    this.distractedUntil = -Infinity;
    this._nextThinkAt = -Infinity;
    this._started = false;
  }

  static standardBehaviours() {
    return [new BoardBehaviour(), new HealBehaviour(), new EngageBehaviour(), new InvestigateBehaviour(),
      new LootBehaviour(), new AdvanceBehaviour()];
  }

  static standardReflexes() {
    return [new WeaponChoiceReflex(), new ReloadReflex()];
  }

  /** The current behaviour (a BotBehaviour), or null before the first update. */
  get behaviour() {
    return this.machine.current;
  }

  get distracted() {
    return this.time < this.distractedUntil;
  }

  /** Game time of the next look around. */
  get nextThinkAt() {
    return this._nextThinkAt;
  }

  /** Puts the next look around at game time `time` (a squad staggers its brains' looks onto different steps). */
  thinkFrom(time) {
    this._nextThinkAt = time;
  }

  /** One step of `dt` seconds: returns the BotCommand for this step. */
  update(dt, view) {
    this.time = view.time;
    this.self = view.self();
    this.loadout = view.loadout;
    if (!this._started) {
      this.aim.yaw = this.aim.wantYaw = this.self.yaw;
      this.aim.pitch = this.aim.wantPitch = this.self.pitch ?? 0;
      this._started = true;
    }
    if (!this.self.alive || this.self.downed || this.self.pinned) {
      this.command.reset();
      return this._finish(dt);
    }
    if (this.time >= this._nextThinkAt) {
      this._nextThinkAt = this.time + this.thinkSeconds;
      this.perceive(view);
    }
    // Losing focus: the hands keep doing what they did, but nothing new is noticed or shot.
    if (this.distracted) {
      this.command.fire = false;
      this.command.interact = false;
      this.command.reload = false;
      this.command.switchTo = null;
      return this._finish(dt);
    }
    if (this.random() < this.skill.distractionPerSecond * dt) {
      this.distractedUntil = this.time + this.skill.distractionSeconds;
    }
    this.command.reset();
    this.machine.change(this.behaviours.find(behaviour => behaviour.wants(this)) ?? null);
    this.machine.update(dt);
    for (const reflex of this.reflexes) reflex.apply(this);
    return this._finish(dt);
  }

  /** Takes in what the screen shows right now. */
  perceive(view) {
    const viewer = { x: this.self.x, y: this.self.y, z: this.self.z, yaw: this.aim.yaw };
    this.awareness.observe(this.perception.scanEnemies(viewer, view.enemies), this.time, viewer);
    for (const item of view.items()) {
      if (!this.perception.canSee(viewer, item.position, 0.6)) continue;
      if (item.empty) this.knownItems.delete(item.id);
      else this.knownItems.set(item.id, { ...item, x: item.position.x, z: item.position.z });
    }
  }

  _finish(dt) {
    this.aim.update(dt);
    this.command.yaw = this.aim.yaw;
    this.command.pitch = this.aim.pitch;
    return this.command;
  }

  // ---- helpers for behaviours ------------------------------------------------------------------

  /** Walk toward `point` around obstacles, looking where it goes. */
  walkTo(point, { sprint = false } = {}) {
    const waypoint = this.navigator.waypoint(this.self, point, this.time);
    let dx = waypoint.x - this.self.x;
    let dz = waypoint.z - this.self.z;
    if (Math.hypot(dx, dz) < 1e-3) return this.standStill();
    this.aim.lookAt(yawToward(this.self, waypoint), 0);
    if (this.navigator.sidestepping(this.time)) {
      const side = this.navigator.sidestep;
      [dx, dz] = [-dz * side + dx * 0.3, dx * side + dz * 0.3];
    }
    this.command.moveWorld(dx, dz, this.aim.yaw);
    this.command.sprint = sprint && this.command.forward;
    return this.command;
  }

  /** Let go of the movement keys. */
  standStill() {
    this.command.moveWorld(0, 0, this.aim.yaw);
    this.navigator.pause();
    return this.command;
  }

  /** Stand and sweep the view slowly left and right, the way a player keeps watch. */
  holdAndScan() {
    this.standStill();
    this.aim.lookAt(this.aim.yaw + Math.sin(this.time * 0.7) * 0.05, 0);
  }

  /** Sprint when the stamina bar allows it, with the skill's threshold for starting again. */
  wantsSprint() {
    if (!this.self.canSprint) this.sprinting = false;
    else if (!this.sprinting && this.self.stamina >= this.skill.sprintFrom) this.sprinting = true;
    return this.sprinting;
  }
}
