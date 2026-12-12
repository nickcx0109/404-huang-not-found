// Counts on each axis, before sensitivity or scope scaling. Fast motion can arrive
// in a burst, but a large one-off delta is typical of a cursor warp in pointer lock.
const NORMAL_DELTA = 240;
const MAX_DELTA = 720;
const BURST_INTERVAL_MS = 32;
const MAX_GROWTH = 3;

function plausible(delta, previous) {
  return Math.abs(delta) <= NORMAL_DELTA
    || (delta * previous > 0 && Math.abs(delta) <= MAX_GROWTH * Math.abs(previous));
}

/** Rejects whole mouse samples; accepted movement is used at full strength. */
export class MouseSpikeFilter {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 0;
    this.y = 0;
    this.time = -Infinity;
  }

  /** `time` is the monotonic time in ms when the event handler runs. */
  accept(dx, dy, time) {
    const magnitude = Math.max(Math.abs(dx), Math.abs(dy));
    if (!Number.isFinite(magnitude) || magnitude > MAX_DELTA) return false;
    if (magnitude === 0) return true;

    const elapsed = time - this.time;
    const recent = elapsed >= 0 && elapsed <= BURST_INTERVAL_MS;
    if (!plausible(dx, recent ? this.x : 0) || !plausible(dy, recent ? this.y : 0)) return false;

    this.x = dx;
    this.y = dy;
    this.time = time;
    return true;
  }
}
