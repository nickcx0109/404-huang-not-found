import { SoundRule } from './SoundRule.js';
import { EVENTS } from '../game/events.js';

/**
 * The sound of each story moment (EVENTS.STORY_BEAT). Beats that arrive in the same moment (the key
 * card and the elevator on 2F) are spaced `gap` seconds apart on the board clock so they never play
 * on top of each other. Played without a position, in your head, like the wave clear chime.
 */
export class StoryBeatSounds extends SoundRule {
  constructor(events, { gap = 0.6 } = {}) {
    super(events);
    if (!(gap >= 0)) throw new RangeError('The gap between story beat sounds must be 0 or more seconds');
    this.table = new Map();
    this.gap = gap;
    this._free = -Infinity;
  }

  register(beatId, cue) {
    this.table.set(beatId, cue);
    return this;
  }

  subscribe() {
    this.listen(EVENTS.STORY_BEAT, ({ beat }) => this.sound(beat));
  }

  sound(beatId) {
    const cue = this.table.get(beatId);
    if (!cue) return;
    const now = this.board.time;
    const at = Math.max(now, this._free);
    this._free = at + this.gap;
    if (at > now + 1e-9) this.board.later(at - now, cue);
    else this.board.play(cue);
  }
}
