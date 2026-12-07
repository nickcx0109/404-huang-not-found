import { BotBehaviour } from './BotBehaviour.js';

/** How far a bot stepping out of the way keeps its view turned away from its own walking direction (radians). */
const GUARD_OFFSET = 0.5;

/**
 * An AI teammate's default (G51), where a person's bot would advance: walk to the spot behind the person being
 * followed (FollowGoal), sprinting only when far behind and the bar allows. Standing near him it keeps watch,
 * slot 0 looking where he looks (a little to the left), slot 1 behind him, so the two cover front and back.
 * When he is walking and the bot stands in his way (a doorway), it steps out of the line instead.
 */
export class FollowBehaviour extends BotBehaviour {
  constructor({ sprintFrom = 10 } = {}) {
    super('follow');
    this.sprintFrom = sprintFrom;
  }

  wants() {
    return true;
  }

  update(dt, brain) {
    const self = brain.self;
    const leader = brain.team.leader;
    const destination = brain.goal.destination(self);
    if (destination) {
      const distance = leader ? Math.hypot(leader.x - self.x, leader.z - self.z) : 0;
      brain.walkTo(destination, { sprint: distance > this.sprintFrom && brain.wantsSprint() });
      return;
    }
    if (!leader) {
      brain.holdAndScan();
      return;
    }
    if (brain.team.inLeaderPath(self)) {
      this._stepAside(brain, leader);
      return;
    }
    brain.standStill();
    brain.aim.lookAt(brain.slot === 0 ? leader.yaw + GUARD_OFFSET : leader.yaw + Math.PI, 0);
  }

  /** Walks sideways, off the line he faces, to the side the bot is already on (slot decides when dead centre). */
  _stepAside(brain, leader) {
    const self = brain.self;
    const rightX = Math.cos(leader.yaw);
    const rightZ = -Math.sin(leader.yaw);
    const across = (self.x - leader.x) * rightX + (self.z - leader.z) * rightZ;
    const sign = Math.abs(across) > 0.1 ? Math.sign(across) : (brain.slot === 0 ? -1 : 1);
    brain.command.moveWorld(rightX * sign, rightZ * sign, brain.aim.yaw);
    brain.navigator.pause();
    brain.aim.lookAt(leader.yaw, 0);
  }
}
