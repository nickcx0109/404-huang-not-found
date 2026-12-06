import { OutlinePulse } from './OutlinePulse.js';
import { XrayOutlineShell } from './XrayOutlineShell.js';

/** The blue of the next step's outline (the same blue as ObjectiveBeacon). */
export const FOCUS_COLOR = '#4fa8ff';

/**
 * The outlines of what a level's objective shows (see ObjectiveViews): each is a function that makes a
 * new OutlineShell, so a view owns (and disposes) its own. An entry takes options and is not keyed by
 * objective type. Kept apart from ObjectiveViews so that registry does not load three.js.
 */
export function standardObjectiveOutlines({ clock } = {}) {
  return {
    // Chapter 3: the barrels the players are looking for; shown through walls so they are easy to find.
    fuel: () => new XrayOutlineShell({ color: '#ffb03a', pulse: new OutlinePulse({ min: 0.6, max: 1 }), clock }),
    // The next step's thing (chapter 3: key card, lift, stairs, launch pad), blue and through walls;
    // FocusOutlineViews calls it once per prop, with its own scale.
    focus: (options = {}) => new XrayOutlineShell({ color: FOCUS_COLOR, pulse: new OutlinePulse({ min: 0.4, max: 0.85 }), clock, ...options }),
  };
}
