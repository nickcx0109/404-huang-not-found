import { HoldOutObjective } from './HoldOutObjective.js';

/**
 * Hold out while a lock is hacked (chapter 2: the gate lock). It runs exactly like HoldOutObjective, but the
 * HUD shows how far along the hack is (`progress`, 0 to 1) instead of a countdown.
 */
export class HackObjective extends HoldOutObjective {
  /** @param {{seconds: number, label?: string, goal?: string}} data  `seconds` is how long the hack takes */
  constructor(data) {
    super(data);
    this._status = { label: this.label, progress: 0 };
  }

  /** How much of the hack is done, 0 to 1. */
  get progress() { return Math.min(1, Math.max(0, this.elapsed / this.seconds)); }

  get status() {
    this._status.progress = this.progress;
    return this._status;
  }
}
