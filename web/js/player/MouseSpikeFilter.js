// Counts on each axis, before sensitivity or scope scaling.
const NORMAL_DELTA = 240; // per axis; at or below this a sample is always accepted
const MAX_GROWTH = 3; // a large sample may be up to 3x the recent accepted motion on its axis
const WINDOW_MS = 150; // how long accepted motion (and a rejected candidate) counts as "recent"
const SANITY_DELTA = 20000; // above this, always reject (not even a candidate)

const freshAxis = () => ({ peak: 0, peakTime: -Infinity, last: 0, candidate: 0 });

function fresh(time, since) {
  const elapsed = time - since;
  return elapsed >= 0 && elapsed <= WINDOW_MS;
}

/**
 * Rejects whole mouse samples that look like a cursor warp in pointer lock; accepted movement is
 * used at full strength. A sample above 240 counts per axis is accepted when it is at most 3x the
 * accepted motion of the last 150 ms on that axis (sign ignored, so shaking works), or when the
 * previous sample was a rejected large one in the same direction (sustained real motion; that
 * candidate is handed back through `released`). Only accepted samples feed the reference.
 * Trade-off: inside fast motion a warp up to 3x the current motion is accepted, and from
 * stillness the first sample of a jump above 240 is rejected (then released if motion continues).
 */
export class MouseSpikeFilter {
  constructor() {
    /** `{ dx, dy }` of the candidate released by the last `accept` call, or zeros. */
    this.released = { dx: 0, dy: 0 };
    this.reset();
  }

  reset() {
    this.x = freshAxis();
    this.y = freshAxis();
    this.acceptedTime = -Infinity;
    this.candidateTime = -Infinity;
    this.released.dx = 0;
    this.released.dy = 0;
  }

  /** `time` is the monotonic time in ms when the event handler runs. */
  accept(dx, dy, time) {
    this.released.dx = 0;
    this.released.dy = 0;
    const magnitude = Math.max(Math.abs(dx), Math.abs(dy));
    if (!Number.isFinite(magnitude) || magnitude > SANITY_DELTA) return false;

    const candidates = fresh(time, this.candidateTime);
    const okX = this._plausible(this.x, dx, time, candidates);
    const okY = this._plausible(this.y, dy, time, candidates);
    const ok = okX !== false && okY !== false;

    // Capture what this call may release before the candidates are replaced.
    const releaseX = candidates ? this.x.candidate : 0;
    const releaseY = candidates ? this.y.candidate : 0;
    const viaCandidate = okX === 'candidate' || okY === 'candidate';

    this._record(this.x, dx, ok);
    this._record(this.y, dy, ok);
    if (ok) {
      this._feed(this.x, dx, time);
      this._feed(this.y, dy, time);
      this.acceptedTime = time;
      if (viaCandidate) {
        this.released.dx = releaseX;
        this.released.dy = releaseY;
      }
    } else {
      this.candidateTime = time;
    }
    return ok;
  }

  /** Returns false, true, or 'candidate' (accepted on the strength of the previous sample). */
  _plausible(axis, delta, time, candidates) {
    const size = Math.abs(delta);
    if (size <= NORMAL_DELTA) return true;
    const reference = Math.max(
      fresh(time, axis.peakTime) ? axis.peak : 0,
      fresh(time, this.acceptedTime) ? axis.last : 0,
    );
    if (size <= MAX_GROWTH * reference) return true;
    return candidates && delta * axis.candidate > 0 ? 'candidate' : false;
  }

  _record(axis, delta, ok) {
    axis.candidate = !ok && Math.abs(delta) > NORMAL_DELTA ? delta : 0;
  }

  _feed(axis, delta, time) {
    const size = Math.abs(delta);
    axis.last = size;
    if (size >= axis.peak || !fresh(time, axis.peakTime)) {
      axis.peak = size;
      axis.peakTime = time;
    }
  }
}
