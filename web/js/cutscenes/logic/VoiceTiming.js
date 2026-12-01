import { Typewriter } from './Typewriter.js';

/** Share of a caption line's time spent typing; the rest is the pause before the next line. */
export const TYPING_SHARE = 0.85;
const MIN_CHAR_SECONDS = 0.01;
const DEFAULT_GAP_SECONDS = 0.2;

/**
 * How long a shot with a voice lasts.
 *
 *   1. `duration` in the script always wins (the voice is cut off if it is longer);
 *   2. otherwise the voice has to finish: delay + voice + tail, but never shorter than the
 *      shot's own media (`intrinsic`, e.g. a video clip);
 *   3. a voice that could not be loaded counts as no voice: `fallback`.
 */
export function voiceShotDuration({ explicit, voiceSeconds, delay = 0, tail = 0, intrinsic, fallback }) {
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  if (Number.isFinite(voiceSeconds) && voiceSeconds > 0) {
    const own = Number.isFinite(intrinsic) && intrinsic > 0 ? intrinsic : 0;
    return Math.max(delay + voiceSeconds + tail, own);
  }
  return fallback;
}

/**
 * Captions follow the voice unless the script types them by hand
 * (`captions.charSeconds` or `captions.stretch: false`).
 */
export function followsVoice(captions) {
  return captions?.stretch !== false && captions?.charSeconds === undefined;
}

/**
 * Re-times a `captions` block so the typing is spread over the voice: lines get time in
 * proportion to their length, every character takes the same time, and the last line has
 * finished its hold exactly when the voice ends. Returns a new `captions` object.
 */
export function stretchCaptions(captions, voiceSeconds, { delay = 0 } = {}) {
  if (!(Number.isFinite(voiceSeconds) && voiceSeconds > 0)) throw new RangeError('stretchCaptions needs the voice length');
  const gap = Math.max(0, captions.gapSeconds ?? DEFAULT_GAP_SECONDS);
  const texts = captions.lines.map(line => (typeof line === 'string' ? line : line.text));
  const total = texts.reduce((sum, text) => sum + text.length, 0);
  const usable = Math.max(voiceSeconds - gap * (texts.length - 1), MIN_CHAR_SECONDS * total);
  const perChar = Math.max(MIN_CHAR_SECONDS, (usable * TYPING_SHARE) / total);
  return {
    ...captions,
    delaySeconds: delay,
    gapSeconds: gap,
    lines: texts.map(text => {
      const slot = (usable * text.length) / total;
      return { text, charSeconds: perChar, holdSeconds: Math.max(0, slot - perChar * text.length) };
    }),
  };
}

/** `Typewriter` for a captions block, stretched over the voice when there is one and the block follows it. */
export function captionsFor(captions, voiceSeconds, delay) {
  const stretched = followsVoice(captions) && Number.isFinite(voiceSeconds) && voiceSeconds > 0;
  return Typewriter.fromSpec(stretched ? stretchCaptions(captions, voiceSeconds, { delay }) : captions);
}
