import { EngageBehaviour } from './EngageBehaviour.js';

/**
 * A zombie (a Pouncer) holds a teammate down within `radius` metres: shoot that one, even when plainer
 * zombies stand nearer. The pin lets go when its holder dies or has taken enough damage, so the bot stands
 * its ground and shoots (a melee weapon still walks in). Until the holder is in view it walks toward the
 * pinned teammate. Same aiming and trigger discipline as EngageBehaviour; only the choice of target and the
 * movement differ.
 */
export class RescuePinnedBehaviour extends EngageBehaviour {
  constructor({ radius = 20 } = {}) {
    super();
    this.name = 'rescue';
    this.radius = radius;
  }

  /** Whether this pinned teammate is one to help; a subclass can narrow it (LeashedRescueBehaviour). */
  allows(mate, brain) {
    return true;
  }

  chooseTarget(brain) {
    const range = EngageBehaviour.range(brain);
    for (const mate of brain.team.pinned()) {
      if (!this.allows(mate, brain)) continue;
      const contact = brain.awareness.contacts.get(mate.holderId);
      if (contact && brain.time + 1e-9 >= contact.noticeAt && contact.seen && contact.distance <= range) return contact;
    }
    return null;
  }

  _pinnedMate(brain) {
    const self = brain.self;
    let best = null;
    let bestDistance = this.radius;
    for (const mate of brain.team.pinned()) {
      if (!this.allows(mate, brain)) continue;
      const distance = Math.hypot(mate.x - self.x, mate.z - self.z);
      if (distance <= bestDistance) {
        best = mate;
        bestDistance = distance;
      }
    }
    return best;
  }

  wants(brain) {
    return this._pinnedMate(brain) !== null;
  }

  update(dt, brain) {
    if (this.chooseTarget(brain)) {
      super.update(dt, brain);
      return;
    }
    const mate = this._pinnedMate(brain);
    if (!mate) {
      brain.standStill();
      return;
    }
    const distance = Math.hypot(mate.x - brain.self.x, mate.z - brain.self.z);
    brain.walkTo(mate, { sprint: distance > 8 && brain.wantsSprint() });
  }

  /** Stand and shoot; with a melee weapon walk up to it like any fight. */
  _move(brain, target, melee, reach) {
    if (melee) super._move(brain, target, melee, reach);
    else brain.standStill();
  }
}
