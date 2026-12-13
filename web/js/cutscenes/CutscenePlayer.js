import { CaptionView } from './CaptionView.js';
import { MusicTrack } from './MusicTrack.js';
import { forgetFailedPictures, loadPicture } from './MediaLoader.js';
import { LoadWindow } from './logic/LoadWindow.js';

/** Clips fetched at once: the opening is played in order, so the first ones must not wait for the last. */
const CLIPS_AT_ONCE = 3;

/** Longest step the clock may advance in one frame, so a hidden tab does not skip shots on return. */
const MAX_FRAME_SECONDS = 0.1;

/**
 * Plays a CutsceneTimeline on a stage element: mounts each shot when its
 * time comes, moves it, and draws its typewriter captions with key clicks.
 * Each shot's voice and sound effects, and the script's music, are started and
 * stopped here too, on the same clock as the pictures.
 * The player only talks to the Shot interface, never to a concrete type.
 */
export class CutscenePlayer {
  /**
   * @param {HTMLElement} stage
   * @param {import('./logic/CutsceneTimeline.js').CutsceneTimeline} timeline
   * @param {import('./ShotTypes.js').ShotTypes} shotTypes
   * @param {{ assetUrl: (file: string) => string, keyClick?: { play(): void }, retry?: object }} options
   *   `retry`: `{ attempts, timeoutMs, delayMs }` for pictures that fail to load
   */
  constructor(stage, timeline, shotTypes, { assetUrl, keyClick = null, retry }) {
    this.stage = stage;
    this.timeline = timeline;
    this.keyClick = keyClick;
    this.retry = retry;
    this.loads = new LoadWindow(CLIPS_AT_ONCE);
    this.shots = timeline.entries.map(entry => shotTypes.create(entry.spec, { assetUrl, retry, loads: this.loads }));
    this.music = timeline.music ? new MusicTrack(timeline.music, assetUrl) : null;
    this.current = null; // { entry, shot, caption, keys }
    this.raf = 0;
    this.resolve = null;
    this.moveCaption = null;
    this.preloadAbort = new AbortController();
    this.loaded = []; // decoded pictures, kept alive so shots reuse them instead of fetching again
    this.sounding = null; // entry whose sounds have been positioned
    this.clock = 0; // cutscene time of the last drawn frame
  }

  /** Prepares media before playback and resolves timing from loaded clips. */
  async preload() {
    forgetFailedPictures();
    const files = new Set(this.shots.flatMap(shot => shot.pictures));
    // a picture that never loads is skipped (its shot shows no picture); the cutscene goes on
    const pictures = Promise.all([...files].map(src => loadPicture(src, { signal: this.preloadAbort.signal, retry: this.retry })));
    const [loaded] = await Promise.all([
      pictures,
      ...this.shots.map(shot => shot.preload(this.preloadAbort.signal)),
      ...this.shots.map(shot => shot.audio.preload(this.preloadAbort.signal)),
      this.music?.preload(this.preloadAbort.signal),
    ]);
    this.loaded = loaded.filter(Boolean);
    // a voice that loaded sets the shot's length and the pace of its captions; one that did not changes nothing
    for (const entry of this.timeline.entries) {
      const captions = this.shots[entry.index].audio.retimedCaptions(entry.spec.captions);
      if (captions) this.timeline.replaceCaptions(entry.index, captions);
    }
    this.timeline.resolveDurations(entry => {
      const shot = this.shots[entry.index];
      return shot.audio.resolveDuration(shot.resolveDuration(entry.initialDuration), () => shot.resolveDuration(undefined));
    });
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
    this.loads.clear();
    this.#finish('skipped');
  }

  /** After a click or key press: start any sound the browser refused to start before. */
  resumeAudio() {
    if (this.current) this.current.shot.audio.resume(this.clock - this.current.entry.start);
    this.music?.resume();
  }

  navigateCaption(direction) {
    return this.moveCaption?.(direction) ?? false;
  }

  /** Ends playback and drops everything held for the shots. */
  dispose() {
    this.skip();
    for (const shot of this.shots) {
      shot.dispose();
      shot.audio.dispose();
    }
    this.music?.dispose();
    this.loaded = [];
    forgetFailedPictures();
  }

  /** Draws time `t`; returns false once the cutscene is over. */
  #render(t, withSound, immediate, seek = false) {
    const at = this.timeline.at(t);
    if (!at) return false;
    const changed = at.entry !== this.current?.entry;
    if (changed) this.#show(at.entry, at.local, immediate);
    const { entry, shot, caption } = this.current;
    this.clock = t;
    shot.update(at.local / entry.duration, { time: at.local, playing: !immediate, seek: changed || seek });
    if (!immediate) this.#sound(t, at.local, shot, !changed && seek);
    let keys = shot.keystrokes(at.local);
    if (caption) {
      const tw = entry.captions;
      caption.update(tw.at(at.local), tw.cursorOn(at.local));
      keys += tw.keystrokes(at.local);
    }
    if (withSound && keys > this.current.keys) this.keyClick?.play();
    this.current.keys = keys;
    return true;
  }

  /** Voice, sound effects and music for the frame at cutscene time `t`. `jumped`: the playhead was moved inside this shot. */
  #sound(t, local, shot, jumped) {
    if (jumped || this.current.entry !== this.sounding) {
      this.sounding = this.current.entry;
      shot.audio.restart(local);
    }
    shot.audio.update(local);
    if (!this.music) return;
    this.music.start(t, this.timeline.duration);
    this.music.update(t, this.timeline.duration, shot.audio.voiceActive(local));
  }

  #show(entry, local, immediate) {
    this.#clear();
    const shot = this.shots[entry.index];
    shot.mount(this.stage, { immediate });
    const caption = entry.captions ? new CaptionView(this.stage, { position: shot.captionPosition }) : null;
    // start counting from what is already typed, so jumping in mid-line does not click
    const keys = shot.keystrokes(local) + (entry.captions ? entry.captions.keystrokes(local) : 0);
    this.current = { entry, shot, caption, keys };
  }

  #clear() {
    if (!this.current) return;
    this.current.shot.audio.stop();
    this.sounding = null;
    this.current.shot.unmount();
    this.current.caption?.remove();
    this.current = null;
  }

  #finish(how) {
    if (!this.resolve) return;
    cancelAnimationFrame(this.raf);
    this.moveCaption = null;
    this.music?.stop();
    this.#clear();
    const resolve = this.resolve;
    this.resolve = null;
    resolve(how);
  }
}
