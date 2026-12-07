import { LootBehaviour } from './LootBehaviour.js';

/** Picks things up like LootBehaviour, but only within `leash` metres of the person being followed (G51). */
export class LeashedLootBehaviour extends LootBehaviour {
  constructor({ leash = 8, ...rest } = {}) {
    super(rest);
    this.leash = leash;
  }

  allows(item, brain) {
    const leader = brain.team.leader;
    return Boolean(leader) && Math.hypot(item.x - leader.x, item.z - leader.z) <= this.leash;
  }
}
