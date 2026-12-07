import { Reflex } from './Reflexes.js';

/**
 * Keeps an AI teammate's hands off the level objective (G51). E asks the game for everything at once, and the
 * level's own parts answer before a gun on the ground does (PickupInteraction), so an AI that presses E for a
 * rifle beside the lift would call it, board the car or lift a keycard. This clears the E press whenever any
 * part of the objective would answer it right now (`brain.objectiveInReach`, from
 * SessionSeatView#objectiveOffered, the same offer that shows a person the E prompt). Last in the reflex list,
 * so nothing after it presses E again. The price: a gun lying next to the lift is left for the people.
 */
export class ObjectiveHandsReflex extends Reflex {
  apply(brain) {
    if (brain.objectiveInReach) brain.command.interact = false;
  }
}
