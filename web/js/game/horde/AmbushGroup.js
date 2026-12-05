import { GuardPost } from '../../enemies/GuardPost.js';

/** A group's life: it waits for a player to come near, puts its zombies out, then is done for good. */
export const AMBUSH_STATES = Object.freeze({ WAITING: 'waiting', PLACING: 'placing', DONE: 'done' });

/**
 * The state of one fixed group of zombies during a run (the numbers are an AmbushGroupSpec). Once done it never
 * puts out another zombie, so a cleared stretch of road stays quiet. Pure data: no Three.js, no DOM.
 */
export class AmbushGroup {
  /** @param {import('./AmbushSettings.js').AmbushGroupSpec} spec */
  constructor(spec) {
    this.spec = spec;
    this.state = AMBUSH_STATES.WAITING;
    /** Zombies still to put out. */
    this.pending = 0;
    /** Game time after which what is still pending is dropped. */
    this.deadline = 0;
    /** Game time before which no new spot is looked for (after a search found nothing). */
    this.nextTryAt = 0;
    /** The post the group's zombies stand guard under; one per group so the first to notice wakes the rest. */
    this.post = null;
    this.placed = 0;
    this.dropped = 0;
  }

  get id() { return this.spec.id; }

  /** A player came near: the group starts putting out `count` zombies, giving up at game time `deadline`. */
  begin(count, deadline) {
    if (this.state !== AMBUSH_STATES.WAITING) return;
    this.state = AMBUSH_STATES.PLACING;
    this.pending = count;
    this.deadline = deadline;
    this.post = new GuardPost(this.spec.wakeDistance);
  }

  /** One zombie of the group was put out. */
  place() {
    this.pending--;
    this.placed++;
    if (this.pending <= 0) this.finish();
  }

  /** Ends the group: whatever is still pending is dropped. */
  finish() {
    this.dropped += Math.max(0, this.pending);
    this.pending = 0;
    this.state = AMBUSH_STATES.DONE;
  }
}
