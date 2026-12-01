import { CaptionView } from './CaptionView.js';

/** Longest step the clock may advance in one frame, so a hidden tab does not skip shots on return. */
const MAX_FRAME_SECONDS = 0.1;

/**
 * Plays a CutsceneTimeline on a stage element: mounts each shot when its
 * time comes, moves it, and draws its typewriter captions with key clicks.
 * The player only talks to the Shot interface, never to a concrete type.
 */
export class CutscenePlayer {
  /**
   * @param {HTMLElement} stage
   * @param {import('./logic/CutsceneTimeline.js').CutsceneTimeline} timeline
   * @param {import('./ShotTypes.js').ShotTypes} shotTypes
   * @param {{ assetUrl: (file: string) => string, keyClick?: { play(): void } }} options
   */
  constructor(stage, timeline, shotTypes, { assetUrl, keyClick = null }) {
    this.stage = stage;
    this.timeline = timeline;
    this.keyClick = keyClick;
    this.shots = timeline.entries.map(entry => shotTypes.create(entry.spec, { assetUrl }));
    this.current = null; // { entry, shot, caption, keys }
    this.raf = 0;
    this.resolve = null;
    this.loaded = []; // decoded pictures, kept alive so shots reuse them instead of fetching again
  }

  /** Loads every picture first so no shot pops in half-drawn. */
  async preload() {
    const files = new Set(this.shots.flatMap(shot => shot.pictures));
    this.loaded = await Promise.all([...files].map(async src => {
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
      } catch {
        throw new Error(`Could not load cutscene picture ${src}`);
      }
      return img;
    }));
  }

  /**
   * Plays from `from` seconds. Resolves with 'ended' or 'skipped'.
   * With `freeze`, draws that one moment and stays there (for screenshots).
   */
  play({ from = 0, freeze = false } = {}) {
    this.#finish('skipped'); // a second play() ends the first instead of leaking it
    return new Promise(resolve => {
      this.resolve = resolve;
      let t = Math.max(0, Number.isFinite(from) ? from : 0);
      if (freeze) {
        this.#render(t, false, true);
        return;
      }
      let last = null; // the first frame draws `t` itself without moving the clock
      const frame = now => {
        if (last !== null) t += Math.min(MAX_FRAME_SECONDS, Math.max(0, (now - last) / 1000));
        last = now;
        if (!this.#render(t, true, false)) return this.#finish('ended');
        this.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
    });
  }

  skip() {
    this.#finish('skipped');
  }

  /** Ends playback and drops everything held for the shots. */
  dispose() {
    this.#finish('skipped');
    this.loaded = [];
  }

  /** Draws time `t`; returns false once the cutscene is over. */
  #render(t, withSound, immediate) {
    const at = this.timeline.at(t);
    if (!at) return false;
    if (at.entry !== this.current?.entry) this.#show(at.entry, at.local, immediate);
    const { entry, shot, caption } = this.current;
    shot.update(at.local / entry.duration);
    if (caption) {
      const tw = entry.captions;
      caption.update(tw.at(at.local), tw.cursorOn(at.local));
      const keys = tw.keystrokes(at.local);
      if (withSound && keys > this.current.keys) this.keyClick?.play();
      this.current.keys = keys;
    }
    return true;
  }

  #show(entry, local, immediate) {
    this.#clear();
    const shot = this.shots[entry.index];
    shot.mount(this.stage, { immediate });
    const caption = entry.captions ? new CaptionView(this.stage, { position: entry.spec.captions.position }) : null;
    // start counting from what is already typed, so jumping in mid-line does not click
    this.current = { entry, shot, caption, keys: entry.captions ? entry.captions.keystrokes(local) : 0 };
  }

  #clear() {
    if (!this.current) return;
    this.current.shot.unmount();
    this.current.caption?.remove();
    this.current = null;
  }

  #finish(how) {
    if (!this.resolve) return;
    cancelAnimationFrame(this.raf);
    this.#clear();
    const resolve = this.resolve;
    this.resolve = null;
    resolve(how);
  }
}
