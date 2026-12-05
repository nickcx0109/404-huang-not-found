import { OutlinePulse } from './OutlinePulse.js';
import { OutlineShell } from './OutlineShell.js';

/**
 * The outlines of what a level's objective shows, by objective `type` (see ObjectiveViews): each is a
 * function that makes a new OutlineShell, so a view owns (and disposes) its own. Kept apart from
 * ObjectiveViews so that registry does not load three.js.
 */
export function standardObjectiveOutlines({ clock } = {}) {
  return {
    // Chapter 3: the barrels the players are looking for.
    fuel: () => new OutlineShell({ color: '#ffb03a', pulse: new OutlinePulse({ min: 0.6, max: 1 }), clock }),
  };
}
