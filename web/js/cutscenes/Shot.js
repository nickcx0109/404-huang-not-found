import { ShotAudio } from './ShotAudio.js';
import { ScreenText } from './ScreenText.js';

/**
 * One shot of a cutscene: something drawn on the stage for a while.
 * Template Method: the base class mounts, fades in and removes the shot;
 * subclasses only say what to build (`build`) and how it moves (`update`).
 * New kinds of shots are subclasses registered in `ShotTypes`.
 */
export class Shot {
  /**
   * @param {object} spec  this shot's entry in the cutscene JSON
   * @param {{ assetUrl: (file: string) => string }} options
   */
  constructor(spec, { assetUrl, retry }) {
    this.spec = spec;
    this.assetUrl = assetUrl;
    /** `{ attempts, timeoutMs, delayMs }` for loading this shot's media; see `retryLoad`. */
    this.retry = retry;
    /** Voice and sound effects from the shot's JSON; inert when it has none. */
    this.audio = new ShotAudio(spec, assetUrl);
    this.root = null;
    this.fadeFrame = 0;
  }

  /** Picture files this shot needs, so the player can load them before it starts. */
  get pictures() {
    return [];
  }

  preload() {}

  resolveDuration(fallback) {
    return fallback;
  }

  dispose() {}

  /** Where the captions sit (`bottom`, `center`, `raised`); a shot kind may pick its own default. */
  get captionPosition() {
    return this.spec.captions?.position;
  }

  /** Non-space characters this shot has typed by itself up to `local` seconds, for the key clicks. */
  keystrokes(local) { // eslint-disable-line no-unused-vars
    return 0;
  }

  /** Builds the shot's element. Subclasses must override. */
  build() {
    throw new Error(`${this.constructor.name} must implement build()`);
  }

  /** Moves the shot to `progress` (0 at the start of the shot, 1 at the end). */
  update(progress) {} // eslint-disable-line no-unused-vars

  /** `immediate` skips the fade-in, for a frozen frame that must be fully visible at once. */
  mount(stage, { immediate = false } = {}) {
    this.root = this.build();
    this.root.classList.add('cs-shot');
    if (this.spec.onScreen) this.root.append(ScreenText.element(this.spec.onScreen));
    if (this.audio.failed) this.root.append(this.#audioWarning());
    stage.append(this.root);
    this.update(0);
    if (immediate) {
      this.root.classList.add('cs-immediate', 'cs-shown');
      return;
    }
    // next frame, so the fade-in transition runs
    this.fadeFrame = requestAnimationFrame(() => this.root?.classList.add('cs-shown'));
  }

  unmount() {
    cancelAnimationFrame(this.fadeFrame);
    this.fadeFrame = 0;
    this.root?.remove();
    this.root = null;
  }

  /** Like the video placeholder: say a sound file is missing, and let the cutscene go on. */
  #audioWarning() {
    const note = document.createElement('div');
    note.className = 'cs-audio-fail';
    note.textContent = '音檔無法播放';
    return note;
  }
}
