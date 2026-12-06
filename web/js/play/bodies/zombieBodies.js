import { addBossParts } from './bossBody.js';
import { addPouncerParts } from './pouncerBody.js';

// Which enemy types have a body of their own rather than the shared zombie shape. To give another type its own
// silhouette, write its parts function in this folder and add one line here; ZombieMeshes does not change.
const bodies = new Map([
  ['boss', addBossParts],
  ['pouncer', addPouncerParts],
]);

/** The parts function that builds this type's body, or null when it wears the shared zombie shape. */
export const zombieBody = type => bodies.get(type) ?? null;
