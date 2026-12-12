import { parseVideo, videoTime } from './logic/VideoTiming.js';
import { I18n } from '../i18n/I18n.js';

/** How long the start waits for one clip's first picture; a clip that is later keeps loading and plays once it is there. */
const LOAD_TIMEOUT_MS = 8000;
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
   * Starts loading the clip. The promise settles when the first picture is there, the clip cannot be played or
   * `LOAD_TIMEOUT_MS` is up. A clip that is still on its way then is not given up: it is shown as soon as it
   * arrives. A clip waiting for its turn in the load window does not hold the cutscene back.
   */
  preload(signal) {
    if (signal?.aborted || this.load) return this.load;
    const media = document.createElement('video');
    this.media = media;
    media.className = 'cs-video';
    media.preload = 'auto';
    media.playsInline = true;
    media.loop = this.spec.loop;
    media.muted = this.spec.muted;
    media.addEventListener('error', () => {
      if (this.media === media) this.#fail();
    });
    media.addEventListener('loadeddata', () => {
      if (this.media === media && !(Number.isFinite(media.duration) && media.duration > 0)) this.#fail();
    });
    const start = () => this.#fetch(media, signal);
    if (!this.loads) this.load = start();
    else this.load = this.loads.enqueue(start) ? this.#started : Promise.resolve();
    return this.load;
  }

  #started = null;

  /** Gives the clip its address and resolves when it has a picture, failed, or waited long enough. */
  #fetch(media, signal) {
    if (this.media !== media || signal?.aborted) return Promise.resolve();
    this.#started = new Promise(resolve => {
      const done = () => {
        clearTimeout(timeout);
        media.removeEventListener('loadeddata', done);
        media.removeEventListener('error', done);
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const timeout = setTimeout(done, LOAD_TIMEOUT_MS);
      media.addEventListener('loadeddata', done);
      media.addEventListener('error', done);
      signal?.addEventListener('abort', done);
      media.src = this.src;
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
    if (!this.failed) console.warn(`[cutscene] clip cannot be played: ${this.src}`);
    this.failed = true;
    this.media.pause();
    this.media.hidden = true;
    if (this.placeholder) this.placeholder.hidden = false;
  }
}
