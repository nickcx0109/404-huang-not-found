import { EVENTS } from '../game/events.js';

/** The health a downed player stands back up with; the next chapter's fallen arrive with it too (G120). */
export const REVIVE_HEALTH = 40;

/** DOM-free held interaction. Release, lost range, or incapacity resets all progress. */
export class ReviveInteraction {
  constructor(players, { radius = 2, seconds = 3, health = REVIVE_HEALTH, canReach = () => true, events = null } = {}) {
    if (![radius, seconds, health].every(value => Number.isFinite(value) && value > 0)) throw new RangeError('Invalid revive tuning');
    this.players = players;
    this.radius = radius;
    this.seconds = seconds;
    this.health = health;
    /** (rescuer, downed) => boolean; e.g. LineOfSight#clear so walls block a rescue. */
    this.canReach = canReach;
    /** An EventBus, or null: PLAYER_REVIVED { ownerId: the rescuer, targetId } goes out when someone is stood back up. */
    this.events = events;
    this.held = new Set();
    this.tasks = new Map();
  }

  targetFor(player) {
    if (!player?.damageable.alive || player.downed || player.pinned) return null;
    let target = null, distance = this.radius;
    for (const mate of this.players) {
      if (mate === player || !mate.downed) continue;
      const next = Math.hypot(mate.position.x - player.position.x, mate.position.z - player.position.z);
      if (next <= distance && this.canReach(player, mate)) { target = mate; distance = next; }
    }
    return target;
  }

  hold(id, holding) {
    if (holding) this.held.add(id);
    else { this.held.delete(id); this.tasks.delete(id); }
  }

  take(player) { return Boolean(this.targetFor(player)); }

  offerFor(player, out) {
    const target = this.targetFor(player);
    if (!target) return null;
    Object.assign(out, { name: target.name ?? target.id, verb: 'HOLD TO REVIVE', swap: false, full: false, note: null });
    return out;
  }

  update(dt) {
    for (const player of this.players) {
      const target = this.held.has(player.id) && this.targetFor(player);
      if (!target) { this.tasks.delete(player.id); continue; }
      let task = this.tasks.get(player.id);
      if (task?.target !== target) { task = { target, elapsed: 0 }; this.tasks.set(player.id, task); }
      task.elapsed += dt;
      if (task.elapsed + 1e-9 >= this.seconds) {
        if (target.damageable.revive(this.health)) this.events?.emit(EVENTS.PLAYER_REVIVED, { ownerId: player.id, targetId: target.id });
        this.tasks.delete(player.id);
      }
    }
  }

  progressFor(player) {
    const task = this.tasks.get(player?.id);
    if (!task) return null;
    const name = task.target.name ?? task.target.id;
    return { text: 'REVIVING ' + name, name, fraction: Math.min(1, task.elapsed / this.seconds) };
  }

  /**
   * The rescue under way on this downed player, seen from the ground (G93): who is reviving them and how far,
   * or null when nobody is. With several rescuers the one furthest along is shown.
   */
  revivedBy(player) {
    if (!player) return null;
    let best = null, rescuerId = null;
    for (const [id, task] of this.tasks) {
      if (task.target !== player || (best && best.elapsed >= task.elapsed)) continue;
      best = task; rescuerId = id;
    }
    if (!best) return null;
    const rescuer = this.players.find(mate => mate.id === rescuerId);
    const name = rescuer?.name ?? rescuerId;
    return { text: name + ' IS REVIVING YOU', name, fraction: Math.min(1, best.elapsed / this.seconds) };
  }

  dispose() {
    this.held.clear();
    this.tasks.clear();
  }
}
