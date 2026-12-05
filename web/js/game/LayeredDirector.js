import { WaveDirector } from './WaveDirector.js';

/**
 * Several directors working one level (Composite): each is asked in turn for the next zombie, the first that has
 * one wins, so the earlier parts take what they want and the later ones fill in. Chapter 1 layers its fixed
 * groups (AmbushDirector) over the thin random trickle (AmbientHordeDirector).
 *
 * The `main` part's `settings` stand for the whole (Session reads `settings.rest` and `settings.pathSearchesPerStep`
 * from the director); the zombies handed back come from whichever part wants one.
 */
export class LayeredDirector extends WaveDirector {
  /**
   * @param {WaveDirector[]} parts  at least one, in the order they are asked
   * @param {{main?: WaveDirector}} [options]  the part whose `settings` are the director's own (the first by default)
   */
  constructor(parts, { main = parts[0] } = {}) {
    super();
    if (!Array.isArray(parts) || parts.length === 0 || !parts.every(part => part instanceof WaveDirector)) {
      throw new TypeError('LayeredDirector needs one or more WaveDirectors');
    }
    if (!parts.includes(main)) throw new RangeError('LayeredDirector main must be one of the parts');
    this.parts = parts;
    this.main = main;
    /** How many zombies each part has put out, in the order of `parts` (for the debug read-out and tests). */
    this.spawned = parts.map(() => 0);
  }

  get settings() { return this.main.settings; }

  get openEnded() { return this.parts.some(part => part.openEnded); }

  start(wave, ctx) {
    this.spawned.fill(0);
    for (const part of this.parts) part.start(wave, ctx);
  }

  update(dt, ctx) {
    for (const part of this.parts) part.update(dt, ctx);
  }

  nextSpawn(ctx, result) {
    for (let index = 0; index < this.parts.length; index++) {
      if (!this.parts[index].nextSpawn(ctx, result)) continue;
      this.spawned[index]++;
      return true;
    }
    return false;
  }

  nextReclaim(ctx) {
    for (const part of this.parts) {
      const stray = part.nextReclaim(ctx);
      if (stray) return stray;
    }
    return null;
  }
}
