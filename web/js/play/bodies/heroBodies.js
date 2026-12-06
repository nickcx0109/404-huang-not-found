import { addHeroParts } from '../heroParts.js';
import { addHeroAParts } from './heroBodyA.js';
import { addHeroBParts } from './heroBodyB.js';
import { addHeroCParts } from './heroBodyC.js';

// Which heroes have a body of their own, by the id of their look (heroAppearances.js). To give another hero one,
// write its parts function in this folder and add one line here; HeroMeshes and HeroPortrait do not change.
const bodies = new Map([
  ['A', addHeroAParts],
  ['B', addHeroBParts],
  ['C', addHeroCParts],
]);

/** The parts function that builds this hero's own body, or null when there is none. */
export const heroBody = id => bodies.get(id) ?? null;

/**
 * Builds a hero: their own body where they have one, the shared block figure otherwise — and also when their own
 * body fails, so a mistake in one model can never leave a player invisible. Parts are collected first and only
 * then passed on, which keeps a half-built body from reaching the model.
 * @param {{id: string}} look  @param {Function} part  see heroParts.js
 * @param {Function|null} [own]  the body to try; the registered one unless a test passes another
 */
export function addHeroBody(look, part, own = heroBody(look.id)) {
  if (own) {
    try {
      const parts = [];
      own(look, (...values) => parts.push(values));
      if (parts.length === 0) throw new Error('empty body');
      for (const values of parts) part(...values);
      return;
    } catch (error) {
      console.warn('Could not build hero body, using the block figure:', look.id, error);
    }
  }
  addHeroParts(look, part);
}
