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
    this.moveCaption = null;
    this.preloadAbort = new AbortController();
    this.loaded = []; // decoded pictures, kept alive so shots reuse them instead of fetching again
  }

  /** Prepares media before playback and resolves timing from loaded clips. */
  async preload() {
    const files = new Set(this.shots.flatMap(shot => shot.pictures));
    const pictures = Promise.all([...files].map(async src => {
      const img = new Image();
      img.src = src;
      try {
        await img.decode();
      } catch {
        throw new Error(`Could not load cutscene picture ${src}`);
      }
      return img;
    }));
    const [loaded] = await Promise.all([
      pictures,
      ...this.shots.map(shot => shot.preload(this.preloadAbort.signal)),
    ]);
    this.loaded = loaded;
    this.timeline.resolveDurations(entry => this.shots[entry.index].resolveDuration(entry.initialDuration));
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
        this.#render(t, false, true, true);
        return;
      }
      let last = null; // the first frame draws `t` itself without moving the clock
      this.moveCaption = direction => {
        const next = this.timeline.captionTime(t, direction);
        if (next === undefined) return false;
        t = next + 1e-9; // keep the line start inclusive after subtracting the shot offset
        this.#render(t, false, false, true);
        last = null;
        return true;
      };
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
    this.preloadAbort.abort();
    this.#finish('skipped');
  }

  navigateCaption(direction) {
    return this.moveCaption?.(direction) ?? false;
  }

  /** Ends playback and drops everything held for the shots. */
  dispose() {
    this.skip();
    for (const shot of this.shots) shot.dispose();
    this.loaded = [];
  }

  /** Draws time `t`; returns false once the cutscene is over. */
  #render(t, withSound, immediate, seek = false) {
    const at = this.timeline.at(t);
    if (!at) return false;
    const changed = at.entry !== this.current?.entry;
    if (changed) this.#show(at.entry, at.local, immediate);
    const { entry, shot, caption } = this.current;
    shot.update(at.local / entry.duration, { time: at.local, playing: !immediate, seek: changed || seek });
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
    this.moveCaption = null;
    this.#clear();
    const resolve = this.resolve;
    this.resolve = null;
    resolve(how);
  }
}
