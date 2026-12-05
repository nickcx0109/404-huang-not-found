import { BotBehaviour } from './BotBehaviour.js';
import { SLOT } from '../Loadout.js';

/**
 * Health is low, a bandage is carried and nothing is close: take it out (6) and apply it (left click), then
 * stand still for the three seconds it takes. Keeps priority while the bandage is being applied, because
 * putting it away would cancel it.
 */
export class HealBehaviour extends BotBehaviour {
  constructor({ safeDistance = 6, clickEvery = 0.5 } = {}) {
    super('heal');
    this.safeDistance = safeDistance;
    this.clickEvery = clickEvery;
    this.nextClickAt = 0;
  }

  static applying(brain) {
    const item = brain.loadout.current;
    return brain.loadout.index === SLOT.healing && Boolean(item?.progress?.(brain.time));
  }

  wants(brain) {
    if (HealBehaviour.applying(brain)) return true;
    return brain.self.health <= brain.skill.healAt && brain.loadout.bandages > 0 &&
      brain.awareness.nearestDistance(brain.time) > this.safeDistance;
  }

  update(dt, brain) {
    brain.standStill();
    if (brain.loadout.index !== SLOT.healing) {
      brain.command.switchTo = SLOT.healing;
      return;
    }
    if (HealBehaviour.applying(brain) || brain.time < this.nextClickAt) return;
    this.nextClickAt = brain.time + this.clickEvery;
    brain.command.fire = true;
  }
}
