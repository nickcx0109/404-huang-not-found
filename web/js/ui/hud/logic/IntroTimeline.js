/** The title sequence may never take longer than this (MENU_FLOW.md, M5). */
export const INTRO_MAX_SECONDS = 10;

/** Black, static, the MVIDIA sign struggling to light, then the name of the game. */
export const INTRO_PHASES = Object.freeze([
  Object.freeze({ id: 'black', seconds: 0.7 }),
  Object.freeze({ id: 'noise', seconds: 1.8 }),
  Object.freeze({ id: 'sign', seconds: 3.2 }),
  Object.freeze({ id: 'title', seconds: 2.8 }),
]);

/** For players who asked their system for less motion: the name alone, held briefly. */
export const INTRO_PHASES_STILL = Object.freeze([
  Object.freeze({ id: 'title', seconds: 2.5 }),
]);

/**
 * The title sequence as data: which phase runs at a given second and how far into it we are.
 * Pure logic; IntroScreen turns the answer into pictures.
 */
export class IntroTimeline {
  /** @param {ReadonlyArray<{id: string, seconds: number}>} [phases] */
  constructor(phases = INTRO_PHASES) {
    if (!phases.length) throw new RangeError('An intro needs at least one phase');
    let start = 0;
    this.phases = phases.map(({ id, seconds }) => {
      if (!(seconds > 0)) throw new RangeError('Intro phase "' + id + '" needs a positive length');
      const phase = Object.freeze({ id, start, seconds, end: start + seconds });
      start += seconds;
      return phase;
    });
    this.duration = start;
    if (this.duration > INTRO_MAX_SECONDS) {
      throw new RangeError('The intro is ' + this.duration + ' s long; the limit is ' + INTRO_MAX_SECONDS + ' s');
    }
  }

  /** The sequence for a player's motion preference. */
  static forMotion(reduced) {
    return new IntroTimeline(reduced ? INTRO_PHASES_STILL : INTRO_PHASES);
  }

  /**
   * @param {number} seconds  time since the sequence began
   * @returns {{phase: string, index: number, progress: number, done: boolean}}  `progress` runs 0..1 inside the phase
   */
  at(seconds) {
    const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    if (t >= this.duration) {
      const last = this.phases.at(-1);
      return { phase: last.id, index: this.phases.length - 1, progress: 1, done: true };
    }
    const index = this.phases.findIndex(phase => t < phase.end);
    const phase = this.phases[index];
    return { phase: phase.id, index, progress: (t - phase.start) / phase.seconds, done: false };
  }
}
