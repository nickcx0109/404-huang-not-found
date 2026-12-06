import { CarryOverStore } from './CarryOverStore.js';
import { ObjectiveCarryStore } from './ObjectiveCarryStore.js';

/**
 * Load another level of the chapter: the page reloads, so what the player owns and what the objective
 * carries go through sessionStorage first (plain viewer: nothing). Used by level exits and by an
 * objective that sends the team away (the elevator).
 * @param {{mode?: object, level?: object}} app
 * @param {string} target  level to load
 * @param {string} from  level being left
 */
export function travelTo(app, target, from) {
  const carried = app.mode?.carryOver() ?? null;
  if (carried) new CarryOverStore().save(target, carried);
  const objective = app.mode?.objectiveCarry?.() ?? null;
  if (objective) new ObjectiveCarryStore().save(target, objective);
  const next = new URLSearchParams(window.location.search);
  next.set('level', target);
  next.set('from', from);
  next.delete('spawn');
  window.location.search = next.toString();
}
