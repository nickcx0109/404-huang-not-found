import { PouncerState } from './PouncerState.js';
import { POUNCER_SETTINGS } from './pouncerSettings.js';

/**
 * The jump: a straight dash along the line aimed when the crouch ended (so a player who steps aside is missed),
 * rising and falling in an arc: low cover (up to `leapClearance`) is flown over, higher walls stop it. It catches the first standing player it touches; a wall, or
 * reaching the end of the line, is a miss and it lands in `recover`.
 */
export class LeapState extends PouncerState {
  constructor(settings = POUNCER_SETTINGS) {
    super('leap');
    this.settings = settings;
  }

  get pose() { return 'leap'; }

  update(dt, { pouncer, game }) {
    const flight = pouncer.flight;
    const step = Math.min(this.settings.leapSpeed * dt, flight.total - flight.travelled);
    const moved = pouncer.slide(flight.dirX * step, flight.dirZ * step, game, this.settings.leapClearance);
    flight.travelled += moved;
    const fraction = flight.total > 0 ? Math.min(1, flight.travelled / flight.total) : 1;
    pouncer.lift = this.settings.leapPeak * 4 * fraction * (1 - fraction);
    const caught = pouncer.catchWithin(game);
    if (caught) {
      pouncer.victim = caught;
      pouncer.go('pin');
    } else if (flight.travelled + 1e-6 >= flight.total || moved < step * 0.5) {
      pouncer.go('recover');
    }
  }

  exit({ pouncer }) {
    pouncer.lift = 0;
  }
}
