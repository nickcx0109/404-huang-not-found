import { CarryOverStore } from './CarryOverStore.js';
import { ObjectiveCarryStore } from './ObjectiveCarryStore.js';
import { TeammateCarryStore } from './TeammateCarryStore.js';
import { RunStatsStore } from './RunStatsStore.js';
import { GroundCarryStore } from './GroundCarryStore.js';

/**
 * Load another level of the chapter: the page reloads, so what the player owns, what the AI teammates own
 * and what the objective carries go through sessionStorage first (plain viewer: nothing). Used by level
 * exits and by an objective that sends the team away (the elevator).
 * @param {{mode?: object, level?: object}} app
 * @param {string} target  level to load
 * @param {string} from  level being left
 */
export function travelTo(app, target, from) {
  const carried = app.mode?.carryOver() ?? null;
  if (carried) new CarryOverStore().save(target, carried);
  const mates = app.mode?.teammateCarry?.() ?? null;
  if (mates) new TeammateCarryStore().save(target, mates);
  const objective = app.mode?.objectiveCarry?.() ?? null;
  if (objective) new ObjectiveCarryStore().save(target, objective);
  // The run's stats go on counting on the next floor (G98).
  const stats = app.mode?.runStats?.() ?? null;
  if (stats) new RunStatsStore().save(target, stats);
  // What was left lying on each floor stays there when the team comes back (B45).
  const ground = app.mode?.groundCarry?.() ?? null;
  if (ground) new GroundCarryStore().save(target, ground);
  const next = new URLSearchParams(window.location.search);
  next.set('level', target);
  next.set('from', from);
  next.delete('spawn');
  window.location.search = next.toString();
}
