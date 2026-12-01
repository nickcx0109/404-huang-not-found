import { AudioClip } from './AudioClip.js';
import { Ducker, musicVolume } from './logic/MusicMix.js';

/** Longest clock step the ducking may take at once (a hidden tab must not make it jump). */
const MAX_STEP_SECONDS = 0.1;

/**
 * The background music of a cutscene (the `music` block of the script). It fades in at the
 * start and out at the end, and goes down while a voice speaks. Like every `AudioClip`
 * user it keeps quiet instead of failing when the file or the browser says no.
 */
export class MusicTrack {
  /** @param {NonNullable<ReturnType<import('./logic/MusicMix.js').parseMusic>>} spec */
  constructor(spec, assetUrl) {
    this.spec = spec;
    this.clip = new AudioClip(assetUrl(spec.src), { loop: spec.loop });
    this.ducker = new Ducker(spec);
    this.started = false;
    this.lastTime = null;
  }

  get failed() {
    return this.clip.failed;
  }

  preload(signal) {
    return this.clip.preload(signal);
  }

  /** Begins at cutscene time `t` (the file starts from its beginning, so a late start does not skip the intro). */
  start(t, total) {
    if (this.started) return;
    this.started = true;
    this.lastTime = null;
    this.clip.play(0, musicVolume(t, total, this.spec));
  }

  /** Sets the volume for cutscene time `t`; `speaking` ducks the music. */
  update(t, total, speaking) {
    if (!this.started) return;
    const dt = this.lastTime === null ? 0 : Math.min(MAX_STEP_SECONDS, Math.max(0, t - this.lastTime));
    this.lastTime = t;
    this.clip.setVolume(musicVolume(t, total, this.spec, this.ducker.step(dt, speaking)));
  }

  resume() {
    this.clip.resume(0);
  }

  stop() {
    this.started = false;
    this.clip.stop();
  }

  dispose() {
    this.clip.dispose();
  }
}
