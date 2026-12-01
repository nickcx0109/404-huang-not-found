import { Typewriter } from './Typewriter.js';
import { parseMusic } from './MusicMix.js';

/** Seconds a captioned shot stays up after its last caption, when it has no `duration`. */
export const CAPTION_TAIL_SECONDS = 0.8;
/** Length given to a voiced shot until its voice file has been loaded and measured. */
const PROVISIONAL_VOICE_SECONDS = 3;

/**
 * Lays the shots of a cutscene script end to end and answers which shot is
 * on screen at a given time. Pure data: it does not know how a shot is drawn.
 *
 * Script shape: `{ shots: [{ id, type, duration?, captions? }, ...], next? }`.
 * Shot types may supply an initial duration, then replace it after preloading.
 */
export class CutsceneTimeline {
  constructor(script, durationFor = (_spec, fallback) => fallback) {
    if (!script || !Array.isArray(script.shots) || script.shots.length === 0) {
      throw new RangeError('Cutscene script needs a non-empty shots array');
    }
    const ids = new Set();
    this.entries = script.shots.map((spec, index) => {
      const label = spec?.id ?? `#${index}`;
      if (typeof spec?.type !== 'string' || spec.type.length === 0) {
        throw new RangeError(`Shot ${label} has no type`);
      }
      if (ids.has(label)) throw new RangeError(`Shot id ${label} is used twice`);
      ids.add(label);
      const captions = spec.captions ? Typewriter.fromSpec(spec.captions) : null;
      const fallback = spec.duration ?? (captions ? captions.duration + CAPTION_TAIL_SECONDS : undefined);
      // a voiced shot may have no length of its own: the voice file sets it once it is loaded
      const initialDuration = durationFor(spec, fallback) ?? (spec.voice ? PROVISIONAL_VOICE_SECONDS : undefined);
      return { index, id: label, spec, captions, initialDuration };
    });
    this.resolveDurations(entry => entry.initialDuration);
    this.next = typeof script.next === 'string' ? script.next : null;
    this.music = parseMusic(script.music);
  }

  /** Swaps a shot's captions (re-timed to its voice); call `resolveDurations` afterwards. */
  replaceCaptions(index, captions) {
    this.entries[index].captions = captions;
  }

  resolveDurations(resolve) {
    const durations = this.entries.map(entry => {
      const seconds = resolve(entry);
      if (!(Number.isFinite(seconds) && seconds > 0)) {
        throw new RangeError(`Shot ${entry.id} needs a positive duration or captions`);
      }
      return seconds;
    });
    let start = 0;
    this.captionStarts = [];
    for (const entry of this.entries) {
      entry.start = start;
      entry.duration = durations[entry.index];
      for (const line of entry.captions?.lines ?? []) {
        if (line.start < entry.duration) this.captionStarts.push(start + line.start);
      }
      start += entry.duration;
    }
    this.duration = start;
  }

  /** Nearest caption in the requested direction, including across shot boundaries. */
  captionTime(t, direction) {
    if (direction > 0) return this.captionStarts.find(start => start > t);
    const at = this.at(t);
    const active = at?.entry.captions?.at(at.local).index;
    const currentStart = active >= 0 ? at.entry.start + at.entry.captions.lines[active].start : t;
    return this.captionStarts.findLast(start => start < currentStart);
  }

  /** `{ entry, local }` for time `t`, or `null` once the cutscene is over. */
  at(t) {
    if (t >= this.duration) return null;
    const time = Math.max(0, t);
    for (const entry of this.entries) {
      if (time < entry.start + entry.duration) return { entry, local: time - entry.start };
    }
    return null;
  }

  /** Start time of the shot with this id, for jumping straight to it. */
  startOf(id) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry) throw new RangeError(`No shot ${id}`);
    return entry.start;
  }
}
