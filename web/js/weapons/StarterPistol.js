import { Pistol } from './Pistol.js';

const RELOAD_SECONDS = 1.6;

/**
 * The pistol every player starts with: same handling as the Pistol example, but the reserve never runs out
 * (the magazine still has to be reloaded) and it sits in the sidearm slot, so it is never dropped.
 * Its reload is slower than the example's, so swapping a magazine takes a real moment.
 */
export class StarterPistol extends Pistol {
  constructor(fireMode) {
    super(fireMode);
    this.reserve = Infinity;
    this.maxReserve = Infinity;
    this.reloadSeconds = RELOAD_SECONDS;
  }

  get slot() {
    return 'sidearm';
  }
}
