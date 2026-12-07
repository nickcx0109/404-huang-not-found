import { HERO_IDS } from './heroes.js';

/**
 * Who wears which hero in single player (G73). The person's choice, or null when they never chose: then nobody
 * carries a hero tag and the looks fall back to seat order as before (the person in A's place, the AIs B and C).
 * The AIs take the heroes the person did not choose, in HERO_IDS order.
 */
export class SoloHeroes {
  /** The hero the AI in seat `index` (0 = AI 1) wears, or null when there is none left. */
  static ai(chosen, index) {
    return HERO_IDS.filter(id => id !== (chosen ?? HERO_IDS[0]))[index] ?? null;
  }

  /** Whether the heroes are written on the players (the HUD portraits, the results) at all: only once the person chose. */
  static tags(chosen) {
    return chosen !== null && chosen !== undefined;
  }
}
