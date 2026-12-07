import { HudWidget } from './HudWidget.js';

/**
 * Draws nothing. While a won level leads on to the next chapter (PlayerStatus.continues, G84) there is no result
 * screen to keep the plain 「CLICK TO START」 layer away when the mouse is let go, so this widget does it
 * (SurvivalHud.setStartVisible asks every widget's blocksStart): the next chapter's cutscene comes next, not a start.
 */
export class ContinueGuard extends HudWidget {
  constructor(doc) {
    super(doc, 'continue-guard');
    this.el.hidden = true;
    this.continues = false;
  }

  sync(status) {
    this.continues = status.continues === true;
  }

  get blocksStart() { return this.continues; }
}
