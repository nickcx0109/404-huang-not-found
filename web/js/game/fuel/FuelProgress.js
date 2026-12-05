/**
 * How far the fuel run has got, for the whole chapter: which barrels are in the lift, which blew up,
 * and which are on somebody's back right now. Pure data. It is what crosses a change of floor (a
 * new GameSession is built there) and what later steps of the chapter read: `complete` says the
 * lift has all it needs.
 */
export class FuelProgress {
  static TYPE = 'fuel';
  static VERSION = 1;

  /**
   * @param {object} [parts]
   * @param {string[]} [parts.delivered]  ids of the barrels in the lift
   * @param {string[]} [parts.destroyed]  ids of the barrels that blew up
   * @param {Record<string, string>} [parts.carried]  player id -> id of the barrel on their back
   * @param {number} [parts.required]  barrels the lift needs
   * @param {number} [parts.total]  barrels in the building
   */
  constructor({ delivered = [], destroyed = [], carried = {}, required = 10, total = 20 } = {}) {
    if (!FuelProgress._ids(delivered) || !FuelProgress._ids(destroyed)) throw new TypeError('Fuel progress lists barrel ids');
    if (typeof carried !== 'object' || carried === null || Array.isArray(carried) || !FuelProgress._ids(Object.values(carried))) {
      throw new TypeError('Fuel progress maps player ids to barrel ids');
    }
    if (!Number.isInteger(required) || required < 1 || !Number.isInteger(total) || total < required) {
      throw new TypeError('Invalid fuel totals');
    }
    this.delivered = Object.freeze([...new Set(delivered)]);
    this.destroyed = Object.freeze([...new Set(destroyed)]);
    this.carried = Object.freeze({ ...carried });
    this.required = required;
    this.total = total;
    Object.freeze(this);
  }

  static _ids(list) {
    return Array.isArray(list) && list.every(id => typeof id === 'string' && id !== '');
  }

  /** Barrels in the lift. */
  get count() { return this.delivered.length; }

  /** The lift has all it needs: the next step of the chapter is open. */
  get complete() { return this.count >= this.required; }

  /** Barrels that still exist (in the lift, on a back or on the ground). */
  get usable() { return this.total - this.destroyed.length; }

  /** Too many blew up: the lift can never be filled. */
  get failed() { return this.usable < this.required; }

  toJSON() {
    return { type: FuelProgress.TYPE, version: FuelProgress.VERSION, delivered: this.delivered,
      destroyed: this.destroyed, carried: this.carried, required: this.required, total: this.total };
  }

  /** @returns {FuelProgress|null} null for anything toJSON did not write (another objective's state, an old version) */
  static fromJSON(data) {
    if (data?.type !== FuelProgress.TYPE || data.version !== FuelProgress.VERSION) return null;
    try {
      return new FuelProgress(data);
    } catch (error) {
      return null;
    }
  }
}
