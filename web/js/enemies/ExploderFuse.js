/** Pure countdown for an Exploder's contact fuse. A dead Exploder never advances to detonation. */
export class ExploderFuse {
  constructor(seconds = 0.7) {
    if (!(seconds > 0) || !Number.isFinite(seconds)) throw new RangeError('Fuse duration must be positive');
    this.seconds = seconds;
    this.remaining = null;
  }

  get active() { return this.remaining !== null; }
  get progress() { return this.active ? 1 - this.remaining / this.seconds : 0; }

  start() {
    if (this.active) return false;
    this.remaining = this.seconds;
    return true;
  }

  update(dt, alive = true) {
    if (!this.active || !alive) return false;
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Invalid fuse step');
    this.remaining = Math.max(0, this.remaining - dt);
    return this.remaining <= 1e-9;
  }

  reset() { this.remaining = null; }
}
