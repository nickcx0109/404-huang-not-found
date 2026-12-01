import { Ticker } from './Ticker.js';

/** Seconds the headline bar takes to slide in when the shot starts. */
export const NEWS_INTRO_SECONDS = 0.6;
/** Seconds of one on/off step of the blinking LIVE dot. */
export const LIVE_BLINK_SECONDS = 0.6;

function text(value, label, required = false) {
  if (value === undefined && !required) return null;
  if (typeof value !== 'string' || !value.trim()) throw new RangeError(`news ${label} must be a non-empty string`);
  return value;
}

/**
 * JSON of a news shot:
 *
 *   image | video   the picture behind the news frame (like an image or video shot)
 *   channel         station name in the top-left plate, e.g. "ZNN 新聞台"
 *   tag             the red label next to it (default "LIVE"; "插播" also works)
 *   headline        the bar under the picture
 *   ticker          array of strings that scroll along the bottom edge
 *   tickerSpeed     box widths per second (default 0.12)
 *   captions        what the anchor says, drawn above the headline
 */
export function parseNews(spec) {
  if (typeof spec?.image !== 'string' && typeof spec?.video !== 'string') {
    throw new RangeError('A news shot needs an image or a video behind the frame');
  }
  const ticker = spec.ticker === undefined ? null : new Ticker(spec.ticker, { speed: spec.tickerSpeed });
  return {
    channel: text(spec.channel, 'channel', true),
    tag: text(spec.tag, 'tag') ?? 'LIVE',
    headline: text(spec.headline, 'headline'),
    ticker,
  };
}

/** 0 to 1: how far the headline bar has slid in at `time` seconds into the shot. */
export function newsIntro(time) {
  const p = Math.min(1, Math.max(0, time / NEWS_INTRO_SECONDS));
  return 1 - (1 - p) * (1 - p);
}

/** Whether the red dot in the tag is lit at `time`. */
export function liveDotOn(time) {
  return Math.floor(Math.max(0, time) / LIVE_BLINK_SECONDS) % 2 === 0;
}
