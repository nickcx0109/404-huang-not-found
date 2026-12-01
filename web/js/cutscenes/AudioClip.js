const LOAD_TIMEOUT_MS = 4000;

const clamp01 = value => Math.min(1, Math.max(0, value));

/**
 * One sound file played through an `<audio>` element: a voice, an effect or the music.
 * It never throws and never keeps the cutscene waiting: a file that cannot be loaded
 * or played just sets `failed`, and the timeline carries on without it (like `VideoPanel`).
 *
 * Browsers refuse to start sound before the player has clicked or pressed a key. A
 * refused `play()` sets `blocked`, the clip stays silent, and `resume()` starts it
 * from the right place once a gesture has happened.
 */
export class AudioClip {
  constructor(src, { loop = false } = {}) {
    this.src = src;
    this.loop = loop;
    this.media = null;
    this.load = null;
    this.failed = false;
    this.blocked = false;
    this.wanted = false; // should be sounding right now
    this.volume = 1;
  }

  /** Length in seconds, or `undefined` while unknown or after a failure. */
  get duration() {
    const seconds = this.media?.duration;
    return !this.failed && Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
  }

  /** Loads the file's header. Always resolves; check `failed` afterwards. */
  preload(signal) {
    if (this.load) return this.load;
    if (signal?.aborted) return Promise.resolve();
    let media;
    try {
      media = document.createElement('audio');
    } catch {
      this.failed = true;
      return Promise.resolve();
    }
    this.media = media;
    media.preload = 'auto';
    media.loop = this.loop;
    media.addEventListener('error', () => {
      if (this.media === media) this.failed = true;
    });
    this.load = new Promise(resolve => {
      const done = () => {
        clearTimeout(timeout);
        media.removeEventListener('loadedmetadata', ready);
        media.removeEventListener('error', done);
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const ready = () => {
        if (!(Number.isFinite(media.duration) && media.duration > 0)) this.failed = true;
        done();
      };
      const timeout = setTimeout(() => {
        this.failed = true;
        done();
      }, LOAD_TIMEOUT_MS);
      media.addEventListener('loadedmetadata', ready);
      media.addEventListener('error', done);
      signal?.addEventListener('abort', done);
      media.src = this.src;
    });
    return this.load;
  }

  /** Starts (or restarts) the sound `offset` seconds into the file. */
  play(offset = 0, volume = 1) {
    this.wanted = true;
    this.volume = clamp01(volume);
    const media = this.media;
    if (this.failed || !media) return;
    const length = this.duration;
    let from = Math.max(0, offset);
    if (length !== undefined) {
      if (this.loop) from %= length;
      else if (from >= length) return; // already over
    }
    try {
      media.currentTime = from;
    } catch {
      // not seekable yet: start from the beginning
    }
    media.volume = this.volume;
    this.blocked = false;
    const attempt = media.play();
    attempt?.catch?.(error => {
      if (error?.name === 'NotAllowedError') this.blocked = true;
      else if (error?.name !== 'AbortError') this.failed = true; // AbortError: stopped before it began
    });
  }

  setVolume(volume) {
    this.volume = clamp01(volume);
    if (this.media && !this.failed) this.media.volume = this.volume;
  }

  /** After a gesture: start a clip whose `play()` was refused, from `offset`. */
  resume(offset = 0) {
    if (this.blocked && this.wanted) this.play(offset, this.volume);
  }

  stop() {
    this.wanted = false;
    this.media?.pause();
  }

  dispose() {
    if (!this.media) return;
    this.stop();
    this.media.removeAttribute('src');
    this.media.load();
    this.media = null;
  }
}
