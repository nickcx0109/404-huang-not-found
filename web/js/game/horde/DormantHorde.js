/**
 * The zombies that are resting: left far behind the players, out of sight in the fog, not drawn, not
 * thinking, not searching for paths. Each is only {type, x, z, health, speed}, five fields, recycled
 * from a fixed set of record objects, so even the full 120 cost a few kilobytes and nothing is
 * allocated while they come and go. Pure data and arithmetic: no Three.js, no DOM.
 *
 * While resting a zombie "walks" towards the nearest player in a straight line (`drift`), no thinking,
 * no path search: only its position changes, slid along the walls, so when the players come back (or stop)
 * the horde has closed in rather than waiting where it fell behind.
 *
 * Over `capacity` the one farthest from every player is dropped (that is also the one that rested longest,
 * since they all drift closer): the horde behind you is not remembered forever.
 */
export class DormantHorde {
  /** @param {number} capacity */
  constructor(capacity) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('DormantHorde capacity must be a positive integer');
    this.capacity = capacity;
    this._records = [];
    this._spare = [];
    /** How many were forgotten because the store was full, since the start. */
    this.forgotten = 0;
  }

  get size() { return this._records.length; }

  /** The i-th resting zombie as { type, x, z, health, speed } (a live record, do not keep it). */
  at(index) { return this._records[index]; }

  /** Takes a zombie's state; if that makes more than `capacity`, forgets the one farthest from `players`. */
  add(type, x, z, health, speed, players) {
    const record = this._spare.pop() ?? { type: '', x: 0, z: 0, health: 0, speed: 0 };
    record.type = type;
    record.x = x;
    record.z = z;
    record.health = health;
    record.speed = speed;
    this._records.push(record);
    if (this._records.length > this.capacity) this._forgetFarthest(players);
    return record;
  }

  /** Removes the i-th record (the caller has read it already; it is recycled). */
  removeAt(index) {
    const records = this._records;
    const record = records[index];
    records[index] = records[records.length - 1];
    records.pop();
    this._spare.push(record);
  }

  /**
   * Walks every resting zombie `scale` times its own speed towards the nearest of `players` for `dt` seconds,
   * sliding along the walls of `collision` (a body of `radius` and `height`), and stops `stop` metres short of them.
   */
  drift(dt, players, collision, radius, height, scale, result = { x: 0, z: 0 }, stop = 0.5) {
    if (scale <= 0 || dt <= 0) return;
    for (const record of this._records) {
      const near = DormantHorde.nearest(record.x, record.z, players);
      if (!near) continue;
      const dx = near.x - record.x;
      const dz = near.z - record.z;
      const distance = Math.hypot(dx, dz);
      if (distance < stop + 0.5) continue;
      const step = Math.min(record.speed * scale * dt, distance - stop);
      if (!(step > 0)) continue;
      collision.move(record.x, record.z, dx / distance * step, dz / distance * step, radius, 0, height, result);
      record.x = result.x;
      record.z = result.z;
    }
  }

  clear() {
    while (this._records.length > 0) this._spare.push(this._records.pop());
  }

  /** The controller of the alive player nearest to (x, z), or null. */
  static nearest(x, z, players) {
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (!player.damageable.alive) continue;
      const controller = player.controller;
      const distance = (controller.x - x) * (controller.x - x) + (controller.z - z) * (controller.z - z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = controller;
      }
    }
    return best;
  }

  _forgetFarthest(players) {
    let farthest = 0;
    let farthestDistance = -1;
    for (let index = 0; index < this._records.length; index++) {
      const record = this._records[index];
      const near = DormantHorde.nearest(record.x, record.z, players);
      const distance = near ? (near.x - record.x) * (near.x - record.x) + (near.z - record.z) * (near.z - record.z) : Infinity;
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthest = index;
      }
    }
    this.removeAt(farthest);
    this.forgotten++;
  }
}
