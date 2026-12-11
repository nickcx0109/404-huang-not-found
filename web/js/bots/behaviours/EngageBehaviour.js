import { BotBehaviour } from './BotBehaviour.js';
import { yawToward, pitchToward } from '../AimMotor.js';
import { Loadout, weaponReach } from '../Loadout.js';

/** Weapons that reach less than this are swung, not shot: the bot walks up to the zombie. */
const MELEE_REACH = 4;

/**
 * A zombie the player has noticed is in view and in range: turn onto it and shoot. The crosshair goes to
 * the chest or (by skill) the head, off by a fresh aim error after every shot; the trigger is pulled only
 * once the view has settled close enough, and a semi-automatic gun no faster than the player can click.
 * Better players back away from a zombie that gets close and keep walking toward the goal while the nearest
 * zombie is still far (pushDistance); with a melee weapon the bot walks in instead.
 */
export class EngageBehaviour extends BotBehaviour {
  constructor({ automaticResample = 0.25 } = {}) {
    super('engage');
    this.automaticResample = automaticResample;
    this.targetId = null;
    this.error = { yaw: 0, pitch: 0 };
    this.headshot = false;
    this.lastClickAt = -Infinity;
    this.sampledAt = -Infinity;
  }

  /** How far the bot is willing to fight with what it holds. */
  static range(brain) {
    const reach = weaponReach(brain.loadout.at(brain.loadout.bestCombatSlot()) ?? brain.loadout.current);
    return reach < MELEE_REACH ? Math.min(brain.skill.engageRange, 8) : Math.min(brain.skill.engageRange, reach);
  }

  /** The zombie to shoot at, or null. Subclasses pick a different one (RescuePinnedBehaviour). */
  chooseTarget(brain) {
    return brain.awareness.target(brain.time, EngageBehaviour.range(brain), brain.targetFilter);
  }

  wants(brain) {
    return Boolean(this.chooseTarget(brain));
  }

  enter() {
    this.targetId = null;
  }

  update(dt, brain) {
    const target = this.chooseTarget(brain);
    if (!target) {
      brain.standStill();
      return;
    }
    const self = brain.self;
    const weapon = brain.loadout.current;
    const reach = weaponReach(weapon);
    const melee = reach > 0 && reach < MELEE_REACH;

    this._move(brain, target, melee, reach);
    const moving = brain.command.moving;
    if (target.id !== this.targetId) {
      this.targetId = target.id;
      this.headshot = brain.random() < brain.skill.headshotShare;
      this._sample(brain, target, moving);
    }
    const height = this.headshot ? target.headHeight + 0.2 : target.height * 0.6;
    const eye = (self.y ?? 0) + 1.7;
    brain.aim.lookAt(
      yawToward(self, target) + this.error.yaw,
      pitchToward(eye, target.y + height, target.distance) + this.error.pitch,
    );

    if (!this._canShoot(brain, weapon, target, reach)) return;
    if (weapon.automatic) {
      brain.command.fire = true;
      if (brain.time - this.sampledAt >= this.automaticResample) this._sample(brain, target, moving);
      return;
    }
    if (brain.time - this.lastClickAt < 1 / brain.skill.clicksPerSecond) return;
    if (brain.time + 1e-9 < (weapon.nextFireAt ?? 0)) return;
    this.lastClickAt = brain.time;
    brain.command.fire = true;
    this._sample(brain, target, moving);
  }

  _canShoot(brain, weapon, target, reach) {
    if (!weapon || !target.seen || target.distance > reach || !Loadout.usable(weapon)) return false;
    if (weapon.windupSecondsLeft?.(brain.time) != null) return false;
    if (weapon.usesAmmo && (weapon.reloading || weapon.ammo === 0)) return false;
    // Settled on where the hand meant to aim (the aim error is already in that point).
    return brain.aim.settled(brain.skill.aimTolerance) && (!brain.aimGuard || brain.aimGuard(target));
  }

  _move(brain, target, melee, reach) {
    const self = brain.self;
    if (melee) {
      if (target.distance > reach * 0.7) brain.command.moveWorld(target.x - self.x, target.z - self.z, brain.aim.yaw);
      else brain.standStill();
      return;
    }
    if (brain.skill.backpedal && target.distance < brain.skill.keepDistance) {
      brain.command.moveWorld(self.x - target.x, self.z - target.z, brain.aim.yaw);
      brain.navigator.pause();
      return;
    }
    // Nothing close yet: keep making ground toward the goal while shooting (walking costs some aim).
    const destination = brain.awareness.nearestDistance(brain.time) > brain.skill.pushDistance ? brain.goal.destination(self) : null;
    if (destination) {
      const waypoint = brain.navigator.waypoint(self, destination, brain.time);
      brain.command.moveWorld(waypoint.x - self.x, waypoint.z - self.z, brain.aim.yaw);
      return;
    }
    brain.standStill();
  }

  _sample(brain, target, moving) {
    this.error = brain.skill.sampleAimError(brain.random, target.distance, moving);
    this.sampledAt = brain.time;
  }
}
