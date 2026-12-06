import { OutlinePulse } from './OutlinePulse.js';
import { XrayOutlineShell } from './XrayOutlineShell.js';
import { focusBeaconMesh } from './FocusBeaconMesh.js';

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
    // `strength` (0..1, default 1) scales its opacity: a big prop (the launch pad deck) reads as a tint.
    focus: ({ strength = 1, ...options } = {}) => new XrayOutlineShell({ color: FOCUS_COLOR,
      pulse: new OutlinePulse({ min: 0.4 * strength, max: 0.85 * strength }), clock, ...options }),
    // The source mesh of a `beacon` entry's upright marker (FocusOutlineViews draws it with `focus`).
    focusBeacon: focusBeaconMesh,
  };
}
