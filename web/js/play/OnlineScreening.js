import { playCutscene } from '../cutscenes/playCutscene.js';
import { PartyAudience } from './PartyAudience.js';

/**
 * The chapter's opening, played over the online game while the room is `watching`. The room messages
 * drive it: the first one starts the cutscene, later ones say who skipped, and the one that leaves
 * `watching` closes it.
 */
export class OnlineScreening {
  /**
   * @param {{client: import('../net/NetClient.js').NetClient, i18n: import('../i18n/I18n.js').I18n,
   *   play?: typeof playCutscene, warn?: (message: string) => void}} options
   */
  constructor({ client, i18n, play = playCutscene, warn = message => console.warn(message) }) {
    this.client = client;
    this.i18n = i18n;
    this.play = play;
    this.warn = warn;
    this.audience = null;
  }

  /**
   * Is this `room` message a cutscene to watch? When it names another level than the page shows, the team has
   * won a chapter: this page plays the next chapter's opening first and only then moves on to its level.
   */
  static holds(room) {
    return room?.state === 'watching' && Boolean(room.cutscene);
  }

  get running() {
    return this.audience !== null;
  }

  sync(room) {
    if (!OnlineScreening.holds(room)) return this.stop();
    if (this.audience) return this.audience.show(room);
    const audience = new PartyAudience({
      vote: () => this.client.skipCutscene(),
      report: () => this.client.watched(),
      i18n: this.i18n,
    });
    audience.show(room);
    this.audience = audience;
    this.play(room.cutscene, { audience }).then(result => {
      // A cutscene that could not be shown must not keep the team waiting.
      if (result !== 'ended' && result !== 'skipped') {
        this.warn(`[cutscene] "${room.cutscene}" was not shown (${result}); the team is not kept waiting`);
        audience.over();
      }
    });
  }

  stop() {
    this.audience?.leave();
    this.audience = null;
  }
}
