import { EVENTS } from '../events.js';
import { CutsceneHold } from './CutsceneHold.js';
import { StoryCue } from './StoryCue.js';

/**
 * The cutscenes of the final chapter's roof, one StoryCue each, sharing one CutsceneHold:
 *   boss    when the boss comes up (BOSS_APPEARED), before the fight begins;
 *   ending  when the story is won (VICTORY on a finale level), before the full-clear screen shows.
 * Single player only: online, the server runs the roof and no browser plays these.
 */
export class StoryCues {
  /**
   * @param {object} parts
   * @param {EventBus} parts.events
   * @param {(id: string) => Promise<string>} parts.player  plays a cutscene (playCutscene)
   * @param {() => boolean} parts.finale  whether the level being played ends the story
   * @param {() => void} [parts.release]  called as a cutscene starts (gives the mouse back)
   */
  constructor({ events, player, finale, release }) {
    this.hold = new CutsceneHold();
    const common = { events, player, hold: this.hold, release };
    this.cues = [
      new StoryCue({ ...common, event: EVENTS.BOSS_APPEARED, cutscene: 'boss' }),
      new StoryCue({ ...common, event: EVENTS.VICTORY, cutscene: 'ending', when: () => finale() }),
    ];
  }

  /** The cutscene of the browser, loaded only when one is about to play. */
  static inPage({ events, finale, release }) {
    return new StoryCues({
      events, finale, release,
      player: async id => (await import('../../cutscenes/playCutscene.js')).playCutscene(id),
    });
  }

  /** True while a cutscene plays over the game. */
  get holding() {
    return this.hold.active;
  }

  dispose() {
    for (const cue of this.cues) cue.dispose();
  }
}
