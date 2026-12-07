import { RescuePinnedBehaviour } from './RescuePinnedBehaviour.js';

/** Rescues like RescuePinnedBehaviour, but while the squad holds here (G74b) only a teammate within the leash of the AI's spot. */
export class LeashedRescueBehaviour extends RescuePinnedBehaviour {
  allows(mate, brain) {
    return brain.order?.reaches(brain.slot, mate) ?? true;
  }
}
