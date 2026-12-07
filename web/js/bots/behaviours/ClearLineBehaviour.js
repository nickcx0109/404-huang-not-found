import { BotBehaviour } from './BotBehaviour.js';
import { yawToward, pitchToward } from '../AimMotor.js';
import { EngageBehaviour } from './EngageBehaviour.js';

/**
 * A zombie is in view and in range but the only shots at it would run into a fuel barrel whose blast reaches the
 * bot or a teammate (G72, BlastSafety). EngageBehaviour has already passed (it found nothing it may shoot), so
 * this one keeps facing the zombie and strafes sideways, which moves the line of fire off the barrel; after
 * `flipSeconds` of it still being blocked it strafes the other way (a wall may be in the way). A zombie that
 * walks on changes the line by itself, and any other target or a clear line hands control back to engage.
 */
export class ClearLineBehaviour extends BotBehaviour {
  constructor({ flipSeconds = 1.5 } = {}) {
    super('clear-line');
    this.flipSeconds = flipSeconds;
    this.side = 1;
    this.flippedAt = 0;
  }

  /** The nearest zombie in view and in range whose line runs into a dangerous barrel, or null. */
  _blocked(brain) {
    if (brain.blastSafety.dangerous.length === 0) return null;
    const range = EngageBehaviour.range(brain);
    for (const contact of brain.awareness.noticed(brain.time)) {
      if (contact.seen && contact.distance <= range && brain.blastSafety.targetLineBlocked(brain.self, contact)) return contact;
    }
    return null;
  }

  wants(brain) {
    return this._blocked(brain) !== null;
  }

  enter(brain) {
    this.side = (brain?.slot ?? 0) % 2 === 0 ? 1 : -1;
    this.flippedAt = brain?.time ?? 0;
  }

  update(dt, brain) {
    const contact = this._blocked(brain);
    if (!contact) {
      brain.standStill();
      return;
    }
    if (brain.time - this.flippedAt >= this.flipSeconds) {
      this.side = -this.side;
      this.flippedAt = brain.time;
    }
    const self = brain.self;
    brain.aim.lookAt(yawToward(self, contact), pitchToward((self.y ?? 0) + 1.7, contact.y + contact.height * 0.6, contact.distance));
    // Perpendicular to the way to the zombie, on the chosen side.
    const dx = contact.x - self.x;
    const dz = contact.z - self.z;
    brain.command.moveWorld(-dz * this.side, dx * this.side, brain.aim.yaw);
    brain.navigator.pause();
  }
}
