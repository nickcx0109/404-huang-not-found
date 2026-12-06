import { EVENTS } from '../../game/events.js';
import { HudWidget } from './HudWidget.js';
import { BeatWatch } from './logic/BeatWatch.js';
import { I18n } from '../../i18n/I18n.js';

/**
 * Turns story moments into an event card line and a sound. It draws nothing itself: each frame it
 * hands the PlayerStatus to a BeatWatch and, for every beat that rose, emits EVENTS.ANNOUNCED
 * (EventCard shows the words) and EVENTS.STORY_BEAT (StoryBeatSounds plays the cue).
 *
 * Because it reads PlayerStatus, which SnapshotStatus fills from the server snapshot online, single
 * player and online share one path and nothing new travels over the network. The text is translated
 * when the card is queued.
 */
export class StoryBeatWidget extends HudWidget {
  constructor(doc, { i18n = I18n.default, watch = BeatWatch.standard() } = {}) {
    super(doc, 'beats');
    this.i18n = i18n;
    this.watch = watch;
    this.events = null;
    this.el.hidden = true;
    this.el.setAttribute('aria-hidden', 'true');
  }

  bind(events) {
    this.events = events;
  }

  sync(status) {
    if (!this.events) return;
    for (const beat of this.watch.read(status)) {
      this.events.emit(EVENTS.ANNOUNCED, { text: this.i18n.t(beat.line) });
      this.events.emit(EVENTS.STORY_BEAT, { beat: beat.id });
    }
  }
}
