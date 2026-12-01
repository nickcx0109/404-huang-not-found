import { AudioClip } from './AudioClip.js';
import { parseShotAudio } from './logic/ShotAudioSpec.js';
import { SfxSchedule } from './logic/SfxSchedule.js';
import { captionsFor, voiceShotDuration } from './logic/VoiceTiming.js';

/**
 * The sound of one shot: an optional voice and a list of timed sound effects, read from the
 * shot's own JSON (`voice`, `sfx`, ...). Every `Shot` owns one, so any kind of shot can speak;
 * for a shot without those fields it does nothing at all.
 * The player drives it with the shot's local clock (seconds since the shot appeared).
 */
export class ShotAudio {
  constructor(spec, assetUrl) {
    this.spec = spec;
    const { voice, sfx } = parseShotAudio(spec);
    this.voiceSpec = voice;
    this.voice = voice ? new AudioClip(assetUrl(voice.src)) : null;
    this.cues = sfx.map(cue => ({ ...cue, clip: new AudioClip(assetUrl(cue.src)) }));
    this.schedule = new SfxSchedule(this.cues);
    this.voiceStarted = false;
  }

  get clips() {
    return [...(this.voice ? [this.voice] : []), ...this.cues.map(cue => cue.clip)];
  }

  /** True once any of its files could not be loaded or played. */
  get failed() {
    return this.clips.some(clip => clip.failed);
  }

  get voiceSeconds() {
    return this.voice?.duration;
  }

  /** Loads the headers of every file. Always resolves. */
  preload(signal) {
    return Promise.all(this.clips.map(clip => clip.preload(signal)));
  }

  /**
   * The length of the shot. Without a (loaded) voice this is `base` unchanged;
   * `intrinsic()` gives the shot's own media length, if it has one.
   */
  resolveDuration(base, intrinsic) {
    if (!this.voiceSpec) return base;
    return voiceShotDuration({
      explicit: this.spec.duration,
      voiceSeconds: this.voiceSeconds,
      delay: this.voiceSpec.delay,
      tail: this.voiceSpec.tail,
      intrinsic: intrinsic?.(),
      fallback: base,
    });
  }

  /** Captions re-timed to the voice, or `null` when there is nothing to follow (no voice, or it failed). */
  retimedCaptions(captions) {
    if (!captions || !(this.voiceSeconds > 0)) return null;
    return captionsFor(captions, this.voiceSeconds, this.voiceSpec.delay);
  }

  /** (Re)positions the sounds at `local` seconds into the shot, e.g. when it appears or after a jump. */
  restart(local) {
    this.#silence();
    this.schedule.reset(local);
    this.voiceStarted = false;
  }

  /** Starts the voice and the sound effects whose time has come. Silent when `playing` is false. */
  update(local, { playing = true } = {}) {
    if (!playing) return;
    if (this.voice && !this.voiceStarted && local >= this.voiceSpec.delay) {
      this.voiceStarted = true;
      this.voice.play(local - this.voiceSpec.delay, this.voiceSpec.volume);
    }
    for (const cue of this.schedule.due(local)) cue.clip.play(0, cue.volume);
  }

  /** Whether the voice is speaking at `local`; the music ducks while it is. */
  voiceActive(local) {
    const seconds = this.voiceSeconds;
    return seconds !== undefined && local >= this.voiceSpec.delay && local < this.voiceSpec.delay + seconds;
  }

  /** After a click or key press: start what the browser had refused. */
  resume(local) {
    if (this.voice && this.voiceStarted) this.voice.resume(local - this.voiceSpec.delay);
    for (const cue of this.cues) cue.clip.resume(0);
  }

  stop() {
    this.#silence();
    this.voiceStarted = false;
  }

  dispose() {
    for (const clip of this.clips) clip.dispose();
  }

  #silence() {
    for (const clip of this.clips) clip.stop();
  }
}
