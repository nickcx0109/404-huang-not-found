/**
 * The page furniture of a cutscene: a full-window black layer holding the
 * 16:9 stage, the hold-to-skip hint and a "click to play" prompt. It is added to a
 * host element (usually the page body) and removed again with `close()`, so a
 * cutscene can play inside the game page without leaving the page.
 * All class names start with `cs-` (see web/css/cutscene.css).
 */
import { I18n } from '../i18n/I18n.js';
import { SkipHint } from './SkipHint.js';

export class CutsceneOverlay {
  /**
   * @param {HTMLElement} host  where the overlay is added
   * @param {{i18n?: I18n, hold?: object}} [options]  the words on the overlay follow `i18n` (default `I18n.default`);
   *   `hold` is passed on to SkipHint (clock and frames, for tests)
   */
  constructor(host, { i18n = I18n.default, hold = {} } = {}) {
    this.host = host;
    this.i18n = i18n;
    /** Called when the player asks to skip (Space held until the bar is full). */
    this.onSkip = () => {};
    this.onCaption = () => false;
    this.abort = new AbortController();
    this.cancelStart = () => {};

    this.root = document.createElement('div');
    this.root.className = 'cs-root';
    this.stage = document.createElement('div');
    this.stage.className = 'cs-stage';
    this.skipHint = new SkipHint({ ...hold, text: i18n.t('cutscene.skip'), onFull: () => this.onSkip() });
    this.spaceDown = false;
    this.root.append(this.stage, this.skipHint.element);
    host.append(this.root);

    // Holding Space skips (SkipHint); a key already held when the hint appears does not count. Every key
    // press stops here (capture phase): the page under the overlay (menu, pause screen, game) must not react
    // to it. Enter and Space would also press whatever button has the focus down there (the pause screen's
    // 「進入遊戲」 under the boss cutscene, which took the mouse back mid-cutscene), so their default is
    // cancelled too. Listeners of the overlay's own (waitForStart, the sound resume in playCutscene) are on
    // the window's capture phase as well, so they still hear the key. Key releases go through: a key let go
    // now must not stay held.
    window.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === ' ') {
        this.spaceDown = true;
        if (!event.repeat) this.skipHint.press();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (!this.onCaption(event.key === 'ArrowLeft' ? -1 : 1)) return;
      } else if (!CutsceneOverlay.pressesButton(event)) return;
      event.preventDefault();
    }, { capture: true, signal: this.abort.signal });
    window.addEventListener('keyup', event => {
      if (event.key === ' ') this.#letGo();
      if (CutsceneOverlay.pressesButton(event)) event.preventDefault();
    }, { capture: true, signal: this.abort.signal });
    // the key release is never heard once the window loses the focus
    window.addEventListener('blur', () => this.#letGo(), { signal: this.abort.signal });
  }

  #letGo() {
    this.spaceDown = false;
    this.skipHint.release();
  }

  /** Enter and Space press the focused button. */
  static pressesButton(event) {
    return event.key === 'Enter' || event.key === ' ';
  }

  showSkipHint() {
    this.skipHint.show();
  }

  hideSkipHint() {
    this.skipHint.hide();
  }

  /** Other words for the hint, and a line above it (a team: who has asked to skip). */
  setSkipText(text, note = '') {
    this.skipHint.setText(text, note);
  }

  /**
   * Shows the "click to play" prompt. Browsers only start sound from a click or
   * key press, so `onGesture` runs synchronously inside that event.
   * Resolves once started (or after `cancelStart()`).
   */
  waitForStart(onGesture) {
    const prompt = document.createElement('div');
    prompt.className = 'cs-start';
    const box = document.createElement('div');
    box.className = 'cs-start-box';
    const title = document.createElement('h1');
    title.textContent = this.i18n.t('cutscene.clickToPlay');
    const hint = document.createElement('p');
    hint.textContent = this.i18n.t('cutscene.gateHint');
    box.append(title, hint);
    prompt.append(box);
    this.root.append(prompt);
    return new Promise(resolve => {
      const done = () => {
        prompt.remove();
        this.cancelStart = () => {};
        resolve();
      };
      this.cancelStart = done;
      prompt.addEventListener('click', () => {
        onGesture?.();
        done();
      }, { once: true, signal: this.abort.signal });
      const onKey = event => {
        if (!CutsceneOverlay.pressesButton(event)) return;
        window.removeEventListener('keydown', onKey, true);
        onGesture?.();
        done();
      };
      window.addEventListener('keydown', onKey, { capture: true, signal: this.abort.signal });
    });
  }

  close() {
    this.abort.abort();
    this.skipHint.release();
    if (this.spaceDown) CutsceneOverlay.swallowHeldSpace();
    this.root.remove();
  }

  /**
   * Space is usually still down when holding it has just skipped. Its repeats must not reach the page
   * underneath (a jump, or a press of the focused button) until it is let go.
   */
  static swallowHeldSpace() {
    const done = new AbortController();
    window.addEventListener('keydown', event => {
      if (event.key !== ' ') return;
      if (!event.repeat) return done.abort(); // a new press: the release went unheard
      event.stopPropagation();
      event.preventDefault();
    }, { capture: true, signal: done.signal });
    window.addEventListener('keyup', event => {
      if (event.key !== ' ') return;
      event.preventDefault();
      done.abort();
    }, { capture: true, signal: done.signal });
    window.addEventListener('blur', () => done.abort(), { signal: done.signal });
  }
}
