import { PathFinder } from '../PathFinder.js';

/**
 * Zombie spawns, extra player spawns and markers that have no walking route to the first player spawn
 * (the debug overlay and the console warning list them). A `boss_trigger` marker is a trigger area that
 * may cover a collider on purpose (the roof's launch pad), so it is not checked.
 * @returns {string[]} labels
 */
export function findUnreachable(level, collision) {
  const finder = new PathFinder(collision);
  const home = level.spawns.players[0];
  const missing = [];
  const check = (label, point) => {
    if (!finder.findPath(home.x, home.z, point.x, point.z)) missing.push(label);
  };
  level.spawns.players.slice(1).forEach((s, i) => check('player spawn ' + (i + 1), s));
  level.spawns.zombies.forEach((s) => check('zombie spawn ' + s.id, s));
  level.markers.filter((m) => m.type !== 'boss_trigger').forEach((m) => check('marker ' + m.id, m));
  return missing;
}
