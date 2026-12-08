/**
 * What an AI teammate knows about the rest of the team (G51): where each seat is, who is downed or pinned, and
 * which person to follow. That is what a player reads off the team list and the teammate models; the one thing
 * granted beyond the screen is that a downed teammate within `reviveRadius` counts as known, because a person
 * would call out for help over voice. Fed from SessionSeatView#mates, at the brain's own think rate.
 */
export class TeamAwareness {
  /**
   * @param {{stickiness?: number, reviveRadius?: number}} [options]  stickiness: metres another person must be
   *   nearer than the one being followed before the bot switches
   */
  constructor({ stickiness = 5, reviveRadius = 40 } = {}) {
    this.stickiness = stickiness;
    this.reviveRadius = reviveRadius;
    /** The person being followed (a mate record), or null. */
    this.leader = null;
    /** How fast the leader walks, m/s, from the last two observations. */
    this.leaderSpeed = 0;
    /** Game time of the last `observe`. */
    this.time = 0;
    this._records = new Map();
    this._pinned = [];
    this._last = null;
  }

  /** @param {Array} mates  SessionSeatView#mates() (copied here, the view reuses its records) */
  observe(mates, self, time) {
    const seen = new Set();
    for (const mate of mates) {
      seen.add(mate.id);
      let record = this._records.get(mate.id);
      if (!record) {
        record = {};
        this._records.set(mate.id, record);
      }
      Object.assign(record, mate);
    }
    for (const id of this._records.keys()) if (!seen.has(id)) this._records.delete(id);

    const previous = this._last;
    this.leader = this._chooseLeader(self);
    this.time = time;
    const leader = this.leader;
    if (leader && previous && previous.id === leader.id && time > previous.time) {
      this.leaderSpeed = Math.hypot(leader.x - previous.x, leader.z - previous.z) / (time - previous.time);
    } else {
      this.leaderSpeed = 0;
    }
    this._last = leader ? { id: leader.id, x: leader.x, z: leader.z, time } : null;
  }

  _chooseLeader(self) {
    let pool = [];
    for (const record of this._records.values()) if (record.human && record.standing) pool.push(record);
    if (pool.length === 0) for (const record of this._records.values()) if (record.human) pool.push(record);
    let best = null;
    let bestDistance = Infinity;
    for (const record of pool) {
      const distance = Math.hypot(record.x - self.x, record.z - self.z);
      if (distance < bestDistance) {
        best = record;
        bestDistance = distance;
      }
    }
    const current = this.leader && pool.includes(this._records.get(this.leader.id)) ? this._records.get(this.leader.id) : null;
    if (current && best && current !== best) {
      const currentDistance = Math.hypot(current.x - self.x, current.z - self.z);
      if (bestDistance > currentDistance - this.stickiness) return current;
    }
    return best;
  }

  mate(id) {
    return this._records.get(id) ?? null;
  }

  /** Teammates a blast can still hurt: standing or downed (not dead). */
  hurtable() {
    const list = [];
    for (const record of this._records.values()) if (record.standing || record.downed) list.push(record);
    return list;
  }

  /** The downed teammate (person or AI) nearest to `self` within `reviveRadius`, or null. */
  nearestDowned(self) {
    let best = null;
    let bestDistance = this.reviveRadius;
    for (const record of this._records.values()) {
      if (!record.downed) continue;
      const distance = Math.hypot(record.x - self.x, record.z - self.z);
      if (distance <= bestDistance) {
        best = record;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Teammates a zombie holds down who are not downed yet: [{ id, x, z, holderId }]. The array is reused. */
  pinned() {
    const list = this._pinned;
    list.length = 0;
    for (const record of this._records.values()) if (record.pinned && !record.downed && record.holderId) list.push(record);
    return list;
  }

  /**
   * The standing AI teammate nearest `self` within `room` metres (centre to centre), or null. Two AIs that walked
   * the same way to the person they follow stop where they cross FollowGoal's `near`, on top of each other.
   */
  crowdingMate(self, room) {
    let best = null;
    let bestDistance = room;
    for (const record of this._records.values()) {
      if (record.human || !record.standing) continue;
      const distance = Math.hypot(record.x - self.x, record.z - self.z);
      if (distance < bestDistance) {
        best = record;
        bestDistance = distance;
      }
    }
    return best;
  }

  /**
   * Whether `self` stands in the way of the walking leader: ahead of the leader by 0 to `ahead` metres and
   * less than `width` metres off the line he faces. A standing leader blocks nobody.
   */
  inLeaderPath(self, { ahead = 3, width = 1 } = {}) {
    const leader = this.leader;
    if (!leader || this.leaderSpeed <= 1) return false;
    const dx = self.x - leader.x;
    const dz = self.z - leader.z;
    const fx = -Math.sin(leader.yaw);
    const fz = -Math.cos(leader.yaw);
    const along = dx * fx + dz * fz;
    const across = dx * fz - dz * fx;
    return along >= 0 && along <= ahead && Math.abs(across) < width;
  }
}
