import { BotSeat } from './BotSeat.js';

/**
 * The seat of an AI teammate (G51): a BotSeat whose E only picks things up. A person's E also sends `board`, which the
 * level objective answers (chapter 1's jeep: a standing player inside its marker who asks wins the level). The
 * jeep has no parts to offer (its objective has no `interactions`), so ObjectiveHandsReflex cannot see it, and an AI
 * fetching a gun lying by the jeep used to get in and win the chapter for the people. An AI never finishes an
 * objective, so it never asks.
 */
export class TeammateSeat extends BotSeat {
  pressInteract() {
    this.link.action({ t: 'action', kind: 'pickup' });
  }
}
