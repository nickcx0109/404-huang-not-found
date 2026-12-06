import { StoryBeat } from './StoryBeat.js';

/**
 * Watches PlayerStatus for story beats whose value rose since the last read. Pure: no DOM, no i18n.
 *
 * Rules: it only looks while a run is going; the first value it sees for a beat only seeds it (a
 * carried key card, a player joining late); an unknown value (null/undefined) keeps the old one;
 * drops only update the value, so a restart can fire again; beats that rise together are returned
 * in registration order.
 */
export class BeatWatch {
  static SHOWN_STATES = new Set(['playing', 'wave-break']);

  constructor() {
    this._beats = [];
    this._last = new Map();
    this._fired = [];
  }

  /** @param {StoryBeat} beat @returns {BeatWatch} */
  register(beat) {
    if (!(beat instanceof StoryBeat)) throw new TypeError('BeatWatch.register needs a StoryBeat');
    if (this._beats.some(known => known.id === beat.id)) throw new Error(`Story beat "${beat.id}" is already registered`);
    this._beats.push(beat);
    return this;
  }

  get beats() {
    return [...this._beats];
  }

  /** @returns {StoryBeat[]} the beats that rose this frame (one reused array, emptied each call) */
  read(status) {
    this._fired.length = 0;
    if (!BeatWatch.SHOWN_STATES.has(status?.state)) return this._fired;
    for (const beat of this._beats) {
      const value = beat.read(status);
      if (value === null || value === undefined) continue;
      if (this._last.has(beat.id) && StoryBeat.rose(this._last.get(beat.id), value)) this._fired.push(beat);
      this._last.set(beat.id, value);
    }
    return this._fired;
  }

  /** The chapter 3 beats; the only place that names them. */
  static standard() {
    return new BeatWatch()
      .register(new StoryBeat({ id: 'keycard', line: 'card.keycard', read: status => status.access?.keycard }))
      .register(new StoryBeat({ id: 'lift', line: 'card.liftOpen', read: status => status.access?.open }))
      .register(new StoryBeat({ id: 'bossPhase', line: 'card.bossPhase', read: status => status.gauge?.phase }));
  }
}
