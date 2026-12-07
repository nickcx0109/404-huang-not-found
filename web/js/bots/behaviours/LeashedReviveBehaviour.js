import { ReviveBehaviour } from './ReviveBehaviour.js';

/**
 * Revives like ReviveBehaviour, but while the squad holds here (G74b) only a downed teammate within the leash of
 * the AI's spot counts. The nearest teammate is not picked first and filtered after: one outside the leash must not
 * hide a second one inside it. Without an order (the server's brains) it is ReviveBehaviour, under the same name.
 */
export class LeashedReviveBehaviour extends ReviveBehaviour {
  target(brain) {
    if (!brain.order?.holding) return super.target(brain);
    const self = brain.self;
    let best = null;
    let bestDistance = brain.team.reviveRadius;
    for (const record of brain.team.hurtable()) {
      if (!record.downed || !brain.order.reaches(brain.slot, record)) continue;
      const distance = Math.hypot(record.x - self.x, record.z - self.z);
      if (distance <= bestDistance) {
        best = record;
        bestDistance = distance;
      }
    }
    return best;
  }
}
