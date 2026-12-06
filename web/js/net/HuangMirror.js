import { HUANG_STATES } from '../game/rescue/Huang.js';

const STATES = new Set(Object.values(HUANG_STATES));

/** Huang as the server last said (`snapshot.huang`), shaped like RescueObjective.huangStatus. */
export class HuangMirror {
  constructor() {
    this._status = { state: HUANG_STATES.HIDDEN, x: 0, z: 0, yaw: 0, rise: 0 };
  }

  /** The same object every call. */
  get huangStatus() { return this._status; }

  /**
   * Takes one snapshot's record; anything that is not `{ state, x, z, yaw, rise }` changes nothing.
   * @returns {boolean} true when something changed
   */
  apply(record) {
    if (!record || typeof record !== 'object' || !STATES.has(record.state) ||
      !Number.isFinite(record.x) || !Number.isFinite(record.z) ||
      !Number.isFinite(record.yaw) || !Number.isFinite(record.rise)) return false;
    const status = this._status;
    const changed = record.state !== status.state || record.x !== status.x || record.z !== status.z ||
      record.yaw !== status.yaw || record.rise !== status.rise;
    status.state = record.state;
    status.x = record.x;
    status.z = record.z;
    status.yaw = record.yaw;
    status.rise = record.rise;
    return changed;
  }
}
