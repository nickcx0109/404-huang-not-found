import { MeleeSwing } from './MeleeSwing.js';

/** Wide melee strike. A capped sweep hits the nearest bodies first. */
export class MeleeSweep extends MeleeSwing {
  constructor(maxTargets = Infinity) {
    super();
    this.maxTargets = maxTargets;
  }

  select(candidates) {
    if (this.maxTargets === Infinity) return candidates;
    return [...candidates].sort((a, b) => a.distance - b.distance).slice(0, this.maxTargets);
  }
}
