import { Shot } from './Shot.js';
import { panelFor } from './panelFor.js';
import { parseNews, newsIntro, liveDotOn } from './logic/NewsSpec.js';
import { hasVideo, videoDuration } from './logic/VideoTiming.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * A TV news picture: an image or video behind a drawn frame with a station plate,
 * a red LIVE tag, a headline bar and a scrolling ticker. What the anchor says comes
 * from `captions` (drawn above the headline) and `voice`.
 *
 * JSON: `{ type: "news", image | video, channel, tag?, headline?, ticker?, tickerSpeed?,
 *          captions?, voice?, ... }`. The frame is code-drawn in the game's greens, no real station look.
 */
export class NewsShot extends Shot {
  static durationFor(spec, fallback) {
    return hasVideo(spec) ? videoDuration(spec, fallback) : fallback;
  }

  constructor(spec, options) {
    super(spec, options);
    this.news = parseNews(spec);
    this.panel = panelFor(spec, options.assetUrl, options.loads);
    this.parts = null;
  }

  get pictures() {
    return this.panel.pictures ?? [];
  }

  preload(signal) {
    return this.panel.preload?.(signal, this.retry);
  }

  resolveDuration(fallback) {
    return hasVideo(this.spec) ? videoDuration(this.spec, fallback, this.panel.duration) : fallback;
  }

  /** Captions sit above the headline bar unless the script says otherwise. */
  get captionPosition() {
    return this.spec.captions?.position ?? 'raised';
  }

  build() {
    const root = element('div', 'cs-news');
    const dot = element('span', 'cs-news-dot');
    const tag = element('div', 'cs-news-tag');
    tag.append(dot, element('span', 'cs-news-tag-text', this.news.tag));
    const top = element('div', 'cs-news-top');
    top.append(element('div', 'cs-news-channel', this.news.channel), tag);

    const lower = element('div', 'cs-news-lower');
    const headline = this.news.headline ? element('div', 'cs-news-headline', this.news.headline) : null;
    if (headline) lower.append(headline);
    let track = null;
    if (this.news.ticker) {
      const bar = element('div', 'cs-news-ticker');
      track = element('div', 'cs-news-track', this.news.ticker.text);
      bar.append(track);
      lower.append(bar);
    }
    root.append(this.panel.build(), element('div', 'cs-news-shade'), top, lower);
    this.parts = { dot, top, lower, track };
    return root;
  }

  update(progress, timing) {
    this.panel.update(progress, timing);
    const parts = this.parts;
    if (!parts) return;
    const time = timing?.time ?? 0;
    const intro = newsIntro(time);
    parts.top.style.transform = `translateX(${(intro - 1) * 40}%)`;
    parts.lower.style.transform = `translateY(${(1 - intro) * 100}%)`;
    parts.dot.classList.toggle('cs-off', !liveDotOn(time));
    if (parts.track) {
      const view = parts.track.parentElement?.clientWidth ?? 0;
      const width = parts.track.scrollWidth;
      parts.track.style.transform = `translateX(${this.news.ticker.offset(time, width, view)}px)`;
    }
  }

  unmount() {
    this.panel.unmount?.();
    this.parts = null;
    super.unmount();
  }

  dispose() {
    this.panel.dispose?.();
  }
}
