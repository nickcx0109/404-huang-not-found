import { OutlinePulse } from './OutlinePulse.js';
import { XrayOutlineShell } from './XrayOutlineShell.js';
import { RimXrayOutlineShell } from './RimXrayOutlineShell.js';
import { focusBeaconMesh } from './FocusBeaconMesh.js';

/** The blue of the next step's outline (the same blue as ObjectiveBeacon). */
export const FOCUS_COLOR = '#4fa8ff';

/**
 * How bright the through-wall rims get. They show through every wall, so they stay well below full
 * opacity: a find-it hint, not a glare.
 */
const XRAY_MIN = 0.3;
const XRAY_MAX = 0.55;

/**
 * The outlines of what a level's objective shows (see ObjectiveViews): each is a function that makes a
 * new OutlineShell, so a view owns (and disposes) its own. An entry takes options and is not keyed by
 * objective type. Kept apart from ObjectiveViews so that registry does not load three.js.
 */
export function standardObjectiveOutlines({ clock } = {}) {
  return {
    // Chapter 3: the barrels the players are looking for; a rim shown through walls so they are easy to find.
    fuel: () => new RimXrayOutlineShell({ color: '#ffb03a', pulse: new OutlinePulse({ min: XRAY_MIN, max: XRAY_MAX }), clock }),
    // Chapter 3: where the fuel goes (the freight lift) while it still needs fuel; the barrels' rim and
    // brightness, in the next step's blue (DepotOutlineView).
    depot: () => new RimXrayOutlineShell({ color: FOCUS_COLOR, pulse: new OutlinePulse({ min: XRAY_MIN, max: XRAY_MAX }), clock }),
    // The next step's thing (chapter 3: key card, lift, stairs, launch pad), a blue rim through walls;
    // FocusOutlineViews calls it once per prop, with its own scale (none: a rim of a few centimetres).
    // `strength` (0..1, default 1) scales its opacity.
    focus: ({ strength = 1, ...options } = {}) => new RimXrayOutlineShell({ color: FOCUS_COLOR,
      pulse: new OutlinePulse({ min: XRAY_MIN * strength, max: XRAY_MAX * strength }), clock, ...options }),
    // The source mesh of a `beacon` entry's upright marker, and how it is drawn: a beam has no model
    // under it to cover, so it stays a whole see-through beam, fainter than the rims.
    focusBeacon: focusBeaconMesh,
    focusBeaconOutline: () => new XrayOutlineShell({ color: FOCUS_COLOR,
      pulse: new OutlinePulse({ min: 0.2, max: 0.4 }), clock }),
  };
}
