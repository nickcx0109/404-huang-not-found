import test from 'node:test';
import assert from 'node:assert/strict';
import { retryLoad, retryOptions, DEFAULT_RETRY } from '../web/js/cutscenes/logic/LoadRetry.js';
import { loadPicture, loadStylesheet, pictureFailed, forgetFailedPictures } from '../web/js/cutscenes/MediaLoader.js';
import { PicturePanel } from '../web/js/cutscenes/PicturePanel.js';
import { SkipHint } from '../web/js/cutscenes/SkipHint.js';
import { PartyAudience } from '../web/js/play/PartyAudience.js';
import { VideoPanel } from '../web/js/cutscenes/VideoPanel.js';
import { CutscenePlayer } from '../web/js/cutscenes/CutscenePlayer.js';

const fast = { attempts: 3, timeoutMs: 30, delayMs: 1 };
const tick = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

test('retry options fall back to the defaults for bad numbers', () => {
  assert.deepEqual(retryOptions(), { ...DEFAULT_RETRY });
  assert.deepEqual(retryOptions({ attempts: 0, timeoutMs: -1, delayMs: NaN }), { ...DEFAULT_RETRY });
  assert.deepEqual(retryOptions({ attempts: 2.9, timeoutMs: 10, delayMs: 0 }), { attempts: 2, timeoutMs: 10, delayMs: 0 });
});

test('retryLoad tries again after a failure and stops at the first success', async () => {
  let calls = 0;
  const result = await retryLoad(async (_signal, n) => {
    calls++;
    if (n < 3) throw new Error('nope');
  }, fast);
  assert.deepEqual(result, { ok: true, aborted: false, attempts: 3 });
  assert.equal(calls, 3);
});

test('retryLoad turns a stalled try into a failure, aborts it, and gives up after the last try', async () => {
  const aborted = [];
  const result = await retryLoad((signal, n) => new Promise(() => signal.addEventListener('abort', () => aborted.push(n))), fast);
  assert.deepEqual(result, { ok: false, aborted: false, attempts: 3 });
  assert.deepEqual(aborted, [1, 2, 3]);
});

test('retryLoad never rejects, even when the try throws at once', async () => {
  const result = await retryLoad(() => { throw new Error('sync'); }, { ...fast, attempts: 2 });
  assert.deepEqual(result, { ok: false, aborted: false, attempts: 2 });
});

test('leaving cancels a try in progress and the wait between tries', async () => {
  const leaving = new AbortController();
  let tries = 0;
  const pending = retryLoad(() => { tries++; return new Promise(() => {}); }, { attempts: 5, timeoutMs: 10000, delayMs: 10000 }, leaving.signal);
  await tick();
  leaving.abort();
  assert.deepEqual(await pending, { ok: false, aborted: true, attempts: 1 });
  assert.equal(tries, 1);

  const waiting = new AbortController();
  const second = retryLoad(async () => { throw new Error('x'); }, { attempts: 5, timeoutMs: 1000, delayMs: 10000 }, waiting.signal);
  await tick();
  waiting.abort();
  assert.equal((await second).aborted, true);
  assert.equal((await retryLoad(async () => {}, fast, waiting.signal)).aborted, true, 'already left: no try is made');
});

class FakeImage {
  static plan = [];
  decode() {
    const outcome = FakeImage.plan.shift();
    if (outcome === 'stall') return new Promise(() => {});
    return outcome === 'ok' ? Promise.resolve() : Promise.reject(new Error('broken'));
  }
}

test('a picture is retried, and a picture that never loads gives null instead of an error', async t => {
  t.mock.method(console, 'warn', () => {});
  const createImage = () => new FakeImage();
  FakeImage.plan = ['fail', 'stall', 'ok'];
  const img = await loadPicture('a.webp', { retry: fast, createImage });
  assert.ok(img instanceof FakeImage);
  FakeImage.plan = ['fail', 'fail', 'fail'];
  assert.equal(await loadPicture('b.webp', { retry: fast, createImage }), null);
  const leaving = new AbortController();
  FakeImage.plan = ['stall'];
  const pending = loadPicture('c.webp', { retry: { ...fast, timeoutMs: 10000 }, signal: leaving.signal, createImage });
  leaving.abort();
  assert.equal(await pending, null);
});

class FakeLink extends EventTarget {
  attrs = {};
  setAttribute(name) { this.attrs[name] = ''; }
  remove() { this.removed = true; this.parent?.links.splice(this.parent.links.indexOf(this), 1); }
}

function fakeDocument(outcomes) {
  const head = {
    links: [],
    querySelector: () => head.links.find(link => 'data-x' in link.attrs) ?? null,
    append(link) {
      link.parent = head;
      head.links.push(link);
      const outcome = outcomes.shift();
      if (outcome === 'stall') return;
      setTimeout(() => {
        if (outcome === 'ok') link.sheet = {};
        link.dispatchEvent(new Event(outcome === 'ok' ? 'load' : 'error'));
      }, 0);
    },
  };
  return { head, createElement: () => new FakeLink() };
}

test('a stylesheet is retried with a fresh link, and a broken one is removed', async t => {
  t.mock.method(console, 'warn', () => {});
  let doc = fakeDocument(['error', 'stall', 'ok']);
  assert.equal(await loadStylesheet('c.css', 'data-x', { document: doc, retry: fast }), true);
  assert.equal(doc.head.links.length, 1, 'only the link that loaded stays');

  doc = fakeDocument(['error', 'error', 'error']);
  assert.equal(await loadStylesheet('c.css', 'data-x', { document: doc, retry: fast }), false);
  assert.equal(doc.head.links.length, 0);

  doc = fakeDocument(['stall']);
  const leaving = new AbortController();
  const pending = loadStylesheet('c.css', 'data-x', { document: doc, retry: { ...fast, timeoutMs: 10000 }, signal: leaving.signal });
  leaving.abort();
  assert.equal(await pending, false);
  assert.equal(doc.head.links.length, 0);

  doc = fakeDocument([]);
  const loaded = new FakeLink();
  loaded.attrs['data-x'] = '';
  loaded.sheet = {};
  doc.head.links.push(loaded);
  assert.equal(await loadStylesheet('c.css', 'data-x', { document: doc, retry: fast }), true, 'a loaded sheet is reused');
  assert.equal(doc.head.links[0], loaded);
});

class FakeVideo extends EventTarget {
  loads = 0;
  srcSets = 0;
  paused = true;
  set src(value) { this.srcSets++; this._src = value; }
  get src() { return this._src; }
  removeAttribute() { this._src = undefined; }
  load() { this.loads++; }
  pause() { this.paused = true; }
}

function withVideo(t) {
  const videos = [];
  globalThis.document = { createElement: () => { const v = new FakeVideo(); videos.push(v); return v; } };
  t.after(() => { delete globalThis.document; });
  return videos;
}

test('a video that errors is loaded again and plays when a later try works', async t => {
  const videos = withVideo(t);
  const panel = new VideoPanel({ video: 'c.webm' }, file => file, { t: () => 'failed' });
  const preload = panel.preload(undefined, fast);
  const media = videos[0];
  media.dispatchEvent(new Event('error'));
  await tick(10);
  assert.equal(panel.failed, false, 'an error during loading is not final');
  assert.ok(media.loads >= 1, 'the clip is requested again');
  Object.assign(media, { duration: 3, readyState: 2 });
  media.dispatchEvent(new Event('loadeddata'));
  await preload;
  assert.equal(panel.failed, false);
  assert.equal(panel.duration, 3);
});

test('a video that never loads is marked failed after the last try, and leaving ends the wait', async t => {
  const videos = withVideo(t);
  const panel = new VideoPanel({ video: 'c.webm' }, file => file, { t: () => 'failed' });
  await panel.preload(undefined, { attempts: 2, timeoutMs: 10, delayMs: 1 });
  assert.equal(panel.failed, true);
  assert.equal(videos[0].hidden, true);

  const leaving = new AbortController();
  const other = new VideoPanel({ video: 'd.webm' }, file => file, { t: () => 'failed' });
  const pending = other.preload(leaving.signal, { attempts: 3, timeoutMs: 10000, delayMs: 10000 });
  leaving.abort();
  await pending;
  assert.equal(other.failed, false, 'leaving is not a failure');
});

test('the player carries on when a picture never loads', async t => {
  t.mock.method(console, 'warn', () => {});
  const realImage = globalThis.Image;
  globalThis.Image = class { decode() { return Promise.reject(new Error('gone')); } };
  t.after(() => { globalThis.Image = realImage; });
  const entries = [];
  const timeline = {
    entries, music: null, replaceCaptions() {}, resolveDurations() {},
  };
  const shotTypes = { create: () => ({ pictures: ['x.webp'], preload() {}, audio: { preload() {}, retimedCaptions: () => null } }) };
  const player = new CutscenePlayer({}, timeline, shotTypes, { assetUrl: f => f, retry: { attempts: 2, timeoutMs: 20, delayMs: 1 } });
  await player.preload();
  assert.deepEqual(player.loaded, []);
});

function fakeElement() {
  return { style: {}, className: '', hidden: false, append() {}, addEventListener() {}, set src(v) { this.requested = v; } };
}

test('a picture that failed every try is not requested again when its shot mounts', async t => {
  t.mock.method(console, 'warn', () => {});
  globalThis.document = { createElement: fakeElement };
  t.after(() => { delete globalThis.document; forgetFailedPictures(); });
  const createImage = () => new FakeImage();
  FakeImage.plan = ['fail', 'fail', 'fail'];
  assert.equal(await loadPicture('gone.webp', { retry: fast, createImage }), null);
  assert.equal(pictureFailed('gone.webp'), true);
  const panel = new PicturePanel({ image: 'gone.webp' }, file => file);
  panel.build();
  assert.equal(panel.img.requested, undefined, 'no fourth request');
  assert.equal(panel.img.hidden, true);

  const fine = new PicturePanel({ image: 'ok.webp' }, file => file);
  fine.build();
  assert.equal(fine.img.requested, 'ok.webp', 'a picture that loaded is still drawn');

  // leaving is not a failure, and a new showing starts clean
  const leaving = new AbortController();
  FakeImage.plan = ['stall'];
  const pending = loadPicture('later.webp', { retry: { ...fast, timeoutMs: 10000 }, signal: leaving.signal, createImage });
  leaving.abort();
  await pending;
  assert.equal(pictureFailed('later.webp'), false);
  forgetFailedPictures();
  assert.equal(pictureFailed('gone.webp'), false);
});

test('the skip hold works while media is still loading, and hiding the hint drops a hold in progress', t => {
  globalThis.document = { createElement: fakeElement };
  t.after(() => { delete globalThis.document; });
  let time = 0;
  const frames = [];
  let full = 0;
  const hint = new SkipHint({
    text: 'skip', onFull: () => full++, now: () => time,
    requestFrame: step => frames.push(step), cancelFrame: () => {},
  });
  hint.press();
  assert.equal(hint.charge.holding, false, 'a hidden hint cannot be held');
  hint.show(); // shown by playCutscene before the preload starts
  hint.press();
  time = 2;
  frames.shift()();
  assert.equal(full, 1, 'a full hold during the preload asks to leave');
  hint.press();
  hint.hide();
  assert.equal(hint.element.hidden, true);
  assert.equal(hint.charge.holding, false, 'hiding drops the hold, so a start key cannot carry over');
  time = 10;
  assert.equal(full, 1);
});

test('online, holding Space while loading votes once and asking again waits for the server', () => {
  const votes = [];
  const audience = new PartyAudience({ vote: () => votes.push('skip'), report() {}, i18n: { t: key => key } });
  const room = skipped => ({ you: 'p1', players: [{ id: 'p1', name: 'a', skipped }, { id: 'p2', name: 'b' }] });
  audience.show(room(false));
  audience.skipHeld(() => assert.fail('one player cannot skip for the team'));
  assert.equal(votes.length, 1);
  audience.show(room(true));
  audience.skipHeld(() => assert.fail('nobody leaves alone'));
  audience.skipHeld(() => {});
  assert.equal(votes.length, 1, 'no second vote once the server has counted the first');
  assert.equal(audience.signal.aborted, false, 'only the server moves the team on');
});
