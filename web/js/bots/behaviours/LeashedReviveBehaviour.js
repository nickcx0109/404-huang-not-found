import { ReviveBehaviour } from './ReviveBehaviour.js';

/**
 * Revives like ReviveBehaviour, but while this AI holds a spot (G74b; or was sent to one, G81) only a downed teammate within the leash of
 * the AI's spot counts. The nearest teammate is not picked first and filtered after: one outside the leash must not
 * hide a second one inside it. Without an order (the server's brains) it is ReviveBehaviour, under the same name.
 */
export class LeashedReviveBehaviour extends ReviveBehaviour {
  target(brain) {
    // Only an AI that keeps to a spot is leashed (G81: the others may follow while it holds).
    if (!brain.order?.spotFor(brain.slot)) return super.target(brain);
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
