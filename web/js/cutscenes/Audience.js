/**
 * Who a cutscene is shown to (Strategy). This one is a viewer on their own: a full skip bar ends the
 * cutscene, and it closes as soon as it is over. `playCutscene` calls the rest.
 */
export class Audience {
  /** Aborted when something other than this viewer ends the cutscene, or null when nothing can. */
  get signal() {
    return null;
  }

  /** The overlay the cutscene is drawn on, before it starts. */
  attach(overlay) {}

  /** The viewer held Space until the bar was full; `skip` ends the cutscene on this page. */
  skipHeld(skip) {
    skip();
  }

  /** The cutscene is over; the picture stays up until what is returned resolves. */
  finished() {}
}
