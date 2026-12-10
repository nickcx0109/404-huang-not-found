import { HudWidget } from './HudWidget.js';

/**
 * The start of a run that has no start screen and says nothing about it (G111, in place of G108's StartHint): the game
 * is already on screen, and the browser only needs one click or key press before it gives the game the mouse (the page
 * takes that press itself, see ChapterStart). While the run waits for it, the plain 「CLICK TO START」 layer and the
 * status line's own 「點一下開始」 stay away; the widget itself draws nothing and takes no click.
 */
export class QuietStart extends HudWidget {
  constructor(doc) {
    super(doc, 'quiet-start');
    this.el.hidden = true;
    this.waiting = false;
  }

  /** True while the run waits for its first press. */
  static waits(status) {
    return status.state === 'lobby';
  }

  /** While the run waits, the plain 「CLICK TO START」 layer stays away (SurvivalHud.setStartVisible). */
  get blocksStart() {
    return this.waiting;
  }

  sync(status) {
    const waiting = QuietStart.waits(status);
    if (waiting === this.waiting) return;
    this.waiting = waiting;
    // Read by the CSS that keeps the status line's 「點一下開始」 away; the element itself stays hidden.
    this.el.classList.toggle('is-waiting', waiting);
  }
}
