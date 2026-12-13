import { parseVideo, videoTime } from './logic/VideoTiming.js';
import { I18n } from '../i18n/I18n.js';
import { retryLoad } from './logic/LoadRetry.js';

const SYNC_TOLERANCE_SECONDS = 0.25;

/** A video filling one panel, driven by the same clock as the captions. */
export class VideoPanel {
  /**
   * @param {I18n} [i18n]  language of the "cannot play" notice (default `I18n.default`)
   * @param {import('./logic/LoadWindow.js').LoadWindow|null} [loads]  limits how many clips load at once; none: all at once
   */
  constructor(spec, assetUrl, i18n = I18n.default, loads = null) {
    this.i18n = i18n;
    this.loads = loads;
    this.spec = parseVideo(spec);
    this.src = assetUrl(this.spec.video);
    this.media = null;
    this.failed = false;
    this.load = null;
    this.playAttempt = null;
  }

  get duration() {
    return this.failed ? undefined : this.media?.duration;
  }

  /**
   * Starts loading the clip (waiting for its turn in the load window when there is one). The promise
   * settles when the clip is loaded or given up; a clip still waiting for its turn does not hold the cutscene back.
   * @param {AbortSignal} [signal]  aborts the loading  @param {object} [retry]  see `retryLoad`
   */
  preload(signal, retry) {
    if (signal?.aborted || this.load) return this.load;
    const media = document.createElement('video');
    this.media = media;
    media.className = 'cs-video';
    media.preload = 'auto';
    media.playsInline = true;
    media.loop = this.spec.loop;
    media.muted = this.spec.muted;
    // errors while the tries run are retried; one after a good load (or the last try) fails the clip
    let loading = true;
    media.addEventListener('error', () => {
      if (!loading && this.media === media) this.#fail();
    });
    const start = () => this.#fetch(media, signal, retry, () => { loading = false; });
    if (!this.loads) this.load = start();
    else this.load = this.loads.enqueue(start) ? (this.#started ?? Promise.resolve()) : Promise.resolve();
    return this.load;
  }

  #started = null;

  /** Gives the clip its address and resolves when it is loaded or given up. */
  #fetch(media, signal, retry, loaded) {
    if (this.media !== media || signal?.aborted) return Promise.resolve();
    this.#started = retryLoad((attempt, n) => new Promise((resolve, reject) => {
      const stop = () => {
        media.removeEventListener('loadeddata', ready);
        media.removeEventListener('error', broken);
        attempt.removeEventListener('abort', broken);
      };
      const ready = () => {
        stop();
        if (Number.isFinite(media.duration) && media.duration > 0) resolve();
        else reject(new Error('video has no length'));
      };
      const broken = () => {
        stop();
        reject(new Error('video could not load'));
      };
      media.addEventListener('loadeddata', ready);
      media.addEventListener('error', broken);
      attempt.addEventListener('abort', broken);
      if (n > 1) media.removeAttribute('src');
      media.src = this.src;
      if (n > 1) media.load();
    }), retry, signal).then(result => {
      loaded();
      if (result.aborted) return;
      if (!result.ok) {
        console.warn(`Cutscene video skipped after ${result.attempts} tries: ${this.src}`);
        this.#fail();
      }
    });
    return this.#started;
  }

  build() {
    const element = document.createElement('div');
    element.className = 'cs-panel';
    this.placeholder = document.createElement('span');
    this.placeholder.className = 'cs-video-placeholder';
    this.placeholder.textContent = this.i18n.t('cutscene.videoFailed');
    this.placeholder.hidden = !this.failed;
    element.append(this.placeholder);
    if (this.media) element.append(this.media);
    return element;
  }

  update(_progress, { time, playing, seek } = {}) {
    const media = this.media;
    if (this.failed || !media || media.readyState === 0 || time === undefined) return;
    const target = videoTime(time, media.duration, this.spec.loop);
    if (seek || (!media.seeking && Math.abs(media.currentTime - target) > SYNC_TOLERANCE_SECONDS)) {
      media.currentTime = target;
    }
    if (playing && target < media.duration && media.paused && !media.ended && !this.playAttempt) {
      const attempt = media.play();
      this.playAttempt = attempt;
      attempt.catch(() => {
        if (this.playAttempt === attempt) this.#fail();
      }).finally(() => {
        if (this.playAttempt === attempt) this.playAttempt = null;
      });
    }
  }

  unmount() {
    this.playAttempt = null;
    this.media?.pause();
    this.placeholder = null;
  }

  dispose() {
    if (!this.media) return;
    this.unmount();
    this.media.removeAttribute('src');
    this.media.load();
    this.media = null;
  }

  #fail() {
    this.failed = true;
    this.media.pause();
    this.media.hidden = true;
    if (this.placeholder) this.placeholder.hidden = false;
  }
}
