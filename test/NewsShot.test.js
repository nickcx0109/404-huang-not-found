import test from 'node:test';
import assert from 'node:assert/strict';
import { Ticker } from '../web/js/cutscenes/logic/Ticker.js';
import { parseNews, newsIntro, liveDotOn } from '../web/js/cutscenes/logic/NewsSpec.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { Shot } from '../web/js/cutscenes/Shot.js';
import { NewsShot } from '../web/js/cutscenes/NewsShot.js';
import { installFakeDom } from './support/FakeDom.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const assetUrl = file => '/cut/' + file;
const news = (extra = {}) => ({ type: 'news', image: 'city.webp', channel: 'ZNN 新聞台', ...extra });

test('ticker joins the items in order and scrolls them right to left', () => {
  const ticker = new Ticker(['A', 'B', 'C'], { speed: 0.1, separator: '|' });
  assert.equal(ticker.text, 'A|B|C');
  // the box is 1000 px wide, the text 500 px: it starts just outside the right edge
  assert.equal(ticker.offset(0, 500, 1000), 1000);
  near(ticker.offset(2, 500, 1000), 800); // 0.1 box widths per second = 100 px/s
  near(ticker.offset(10, 500, 1000), 0);
  near(ticker.period(500, 1000), 15); // (1000 + 500) / 100
  near(ticker.offset(15, 500, 1000), 1000, 1e-6); // wrapped around: starts again
  near(ticker.offset(16, 500, 1000), 900, 1e-6);
});

test('ticker without loop leaves the box once and stays out', () => {
  const ticker = new Ticker(['A'], { speed: 0.1, loop: false });
  near(ticker.offset(15, 500, 1000), -500);
  near(ticker.offset(99, 500, 1000), -500);
  assert.equal(ticker.offset(-5, 500, 1000), 1000);
  assert.equal(ticker.offset(3, 500, 0), 0, 'an unmeasured box does not produce NaN');
});

test('ticker pace follows the box width, not pixels', () => {
  const ticker = new Ticker(['A']);
  near(ticker.offset(1, 300, 800) / 800, ticker.offset(1, 300 * 2, 800 * 2) / 1600);
});

test('ticker rejects bad input', () => {
  for (const items of [[], 'text', [''], ['ok', '  '], [3]]) assert.throws(() => new Ticker(items), RangeError);
  assert.throws(() => new Ticker(['A'], { speed: 0 }), RangeError);
  assert.throws(() => new Ticker(['A'], { loop: 'yes' }), RangeError);
});

test('news JSON is checked: a background and a channel are required', () => {
  const parsed = parseNews(news({ headline: '全球緊急狀態', ticker: ['一', '二'], tickerSpeed: 0.2 }));
  assert.equal(parsed.channel, 'ZNN 新聞台');
  assert.equal(parsed.tag, 'LIVE');
  assert.equal(parsed.headline, '全球緊急狀態');
  assert.equal(parsed.ticker.speed, 0.2);
  assert.equal(parseNews(news({ tag: '插播' })).tag, '插播');
  assert.equal(parseNews(news()).ticker, null);
  assert.equal(parseNews(news()).headline, null);
  assert.throws(() => parseNews({ type: 'news', channel: 'X' }), /image or a video/);
  assert.throws(() => parseNews({ type: 'news', image: 'a.webp' }), /channel/);
  assert.throws(() => parseNews(news({ tag: '' })), /tag/);
  assert.throws(() => parseNews(news({ headline: 5 })), /headline/);
  assert.throws(() => parseNews(news({ ticker: [] })), RangeError);
});

test('the headline slides in once and the live dot blinks', () => {
  assert.equal(newsIntro(0), 0);
  assert.equal(newsIntro(5), 1);
  assert.ok(newsIntro(0.3) > 0.5 && newsIntro(0.3) < 1, 'eases out');
  assert.equal(liveDotOn(0), true);
  assert.equal(liveDotOn(0.7), false);
  assert.equal(liveDotOn(1.3), true);
});

test('the registry builds a NewsShot for type "news", over an image or a video', () => {
  const types = createShotTypes();
  assert.ok(types.has('news'));
  const shot = types.create(news(), { assetUrl });
  assert.ok(shot instanceof Shot && shot instanceof NewsShot);
  assert.deepEqual(shot.pictures, ['/cut/city.webp']);
  assert.equal(shot.captionPosition, 'raised');
  assert.equal(types.create(news({ captions: { lines: ['A'], position: 'bottom' } }), { assetUrl }).captionPosition, 'bottom');
  const clip = types.create({ type: 'news', video: 'clip.mp4', channel: 'ZNN' }, { assetUrl });
  assert.deepEqual(clip.pictures, []);
  assert.equal(clip.panel.src, '/cut/clip.mp4');
  assert.throws(() => types.create({ type: 'news', channel: 'ZNN' }, { assetUrl }), RangeError);
});

test('a news shot takes its length from the script, its captions or its voice like any other shot', () => {
  const types = createShotTypes();
  const timeline = new CutsceneTimeline({ shots: [
    news({ id: 'fixed', duration: 6 }),
    news({ id: 'talk', captions: { lines: ['ABCD'], charSeconds: 0.5, holdSeconds: 1 } }),
    news({ id: 'voiced', voice: 'anchor.mp3' }),
  ] }, (spec, fallback) => types.durationFor(spec, fallback));
  assert.equal(timeline.entries[0].duration, 6);
  near(timeline.entries[1].duration, 3.8);
  assert.equal(timeline.entries[2].duration > 0, true);
  assert.throws(() => new CutsceneTimeline({ shots: [news({ id: 'x' })] }, (spec, fallback) => types.durationFor(spec, fallback)), RangeError);
});

test('building the frame draws the station, the tag, the headline and the ticker; updating moves them', t => {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  const shot = createShotTypes().create(news({
    tag: '插播', headline: '多座城市進入緊急狀態', ticker: ['全球晶片持有者異變', '多國宣布緊急狀態'],
  }), { assetUrl });
  const root = shot.build();
  const text = root.allText;
  for (const word of ['ZNN 新聞台', '插播', '多座城市進入緊急狀態', '全球晶片持有者異變', '多國宣布緊急狀態']) {
    assert.ok(text.includes(word), `shows ${word}`);
  }
  const track = root.findAll('cs-news-track')[0];
  shot.update(0, { time: 0 });
  assert.equal(track.style.transform, 'translateX(1000px)'); // box 1000 px wide: starts at the right edge
  shot.update(0.5, { time: 5 });
  assert.notEqual(track.style.transform, 'translateX(1000px)');
  assert.ok(Number.parseFloat(track.style.transform.slice(11)) < 1000, 'moved left');
  const [lower] = root.findAll('cs-news-lower');
  shot.update(0, { time: 0 });
  assert.equal(lower.style.transform, 'translateY(100%)');
  shot.update(1, { time: 3 });
  assert.equal(lower.style.transform, 'translateY(0%)');
  shot.update(0); // Shot.mount draws the first frame without timing
  shot.unmount();
  assert.equal(shot.parts, null);
});

test('a news shot without headline or ticker only draws the plate and the tag', t => {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  const shot = createShotTypes().create(news(), { assetUrl });
  const root = shot.build();
  assert.equal(root.findAll('cs-news-headline').length, 0);
  assert.equal(root.findAll('cs-news-ticker').length, 0);
  shot.update(0.2, { time: 1 });
});
