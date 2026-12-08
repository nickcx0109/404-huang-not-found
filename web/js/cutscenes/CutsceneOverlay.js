/**
 * The page furniture of a cutscene: a full-window black layer holding the
 * 16:9 stage, a skip button and a "click to play" prompt. It is added to a
 * host element (usually the page body) and removed again with `close()`, so a
 * cutscene can play inside the game page without leaving the page.
 * All class names start with `cs-` (see web/css/cutscene.css).
 */
export class CutsceneOverlay {
  /** @param {HTMLElement} host  where the overlay is added */
  constructor(host) {
    this.host = host;
    /** Called when the player asks to skip (Esc or the skip button). */
    this.onSkip = () => {};
    this.onCaption = () => false;
    this.abort = new AbortController();
    this.cancelStart = () => {};

    this.root = document.createElement('div');
    this.root.className = 'cs-root';
    this.stage = document.createElement('div');
    this.stage.className = 'cs-stage';
    this.skipButton = document.createElement('button');
    this.skipButton.type = 'button';
    this.skipButton.className = 'cs-skip';
    this.skipButton.textContent = '跳過 Esc';
    this.skipButton.hidden = true;
    this.skipButton.addEventListener('click', () => this.onSkip(), { signal: this.abort.signal });
    this.root.append(this.stage, this.skipButton);
    host.append(this.root);

    // Esc skips at any time, including before the first click. Every key press stops here (capture phase):
    // the page under the overlay (menu, pause screen, game) must not react to it. Enter and Space would also
    // press whatever button has the focus down there (the pause screen's 「進入遊戲」 under the boss
    // cutscene, which took the mouse back mid-cutscene), so their default is cancelled too. Listeners of
    // the overlay's own (waitForStart, the sound resume in playCutscene) are on the window's capture phase
    // as well, so they still hear the key. Key releases go through: a key let go now must not stay held.
    window.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') this.onSkip();
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (!this.onCaption(event.key === 'ArrowLeft' ? -1 : 1)) return;
      } else if (!CutsceneOverlay.pressesButton(event)) return;
      event.preventDefault();
    }, { capture: true, signal: this.abort.signal });
    window.addEventListener('keyup', event => {
      if (CutsceneOverlay.pressesButton(event)) event.preventDefault();
    }, { capture: true, signal: this.abort.signal });
  }

  /** Enter and Space press the focused button. */
  static pressesButton(event) {
    return event.key === 'Enter' || event.key === ' ';
  }

  showSkipButton() {
    this.skipButton.hidden = false;
  }

  /**
   * Shows the "click to play" prompt. Browsers only start sound from a click or
   * key press, so `onGesture` runs synchronously inside that event.
   * Resolves once started (or after `cancelStart()`).
   */
  waitForStart(onGesture) {
    const prompt = document.createElement('div');
    prompt.className = 'cs-start';
    prompt.innerHTML = '<div class="cs-start-box"><h1>點一下播放</h1><p>Esc：跳過</p></div>';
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
    this.root.remove();
  }
}
