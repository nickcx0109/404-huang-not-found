import test from 'node:test';
import assert from 'node:assert/strict';
import { VideoPanel } from '../web/js/cutscenes/VideoPanel.js';
import { LoadWindow } from '../web/js/cutscenes/logic/LoadWindow.js';

class Media extends EventTarget {
  paused = true;
  readyState = 0;
  duration = NaN;
  currentTime = 0;
  hidden = false;
  children = [];
  append(...nodes) { this.children.push(...nodes); }
  pause() { this.paused = true; }
  play() { this.paused = false; return Promise.resolve(); }
  srcs = [];
  loads = 0;
  removeAttribute() {}
  load() { this.loads += 1; }
  set src(value) { this.srcs.push(value); this.address = value; }
  get src() { return this.address; }
}

const withDocument = t => {
  globalThis.document = { createElement: () => new Media() };
  t.after(() => { delete globalThis.document; });
};
const clip = file => ({ video: file });
const assetUrl = file => `/clips/${file}`;
const flush = () => new Promise(resolve => setImmediate(resolve));
const picture = media => {
  Object.assign(media, { duration: 5, readyState: 3 });
  media.dispatchEvent(new Event('loadeddata'));
};
const settled = async promise => {
  let done = false;
  promise.then(() => { done = true; });
  await new Promise(resolve => setImmediate(resolve));
  return done;
};

const FAST = { attempts: 2, timeoutMs: 20, delayMs: 0 };
const RETRY = { attempts: 2, timeoutMs: 1000, delayMs: 0 };
const quietPanel = (file, i18n = { t: key => key }) => new VideoPanel(clip(file), assetUrl, i18n);

test('a first picture that arrives late, but inside the time limit, loads on the first try', async t => {
  withDocument(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const panel = quietPanel('slow.mp4');
  const load = panel.preload(undefined, RETRY);
  assert.equal(panel.media.src, '/clips/slow.mp4');
  t.mock.timers.tick(900);
  assert.equal(await settled(load), false, 'the clip is still waited for');
  assert.equal(panel.failed, false);

  picture(panel.media);
  await load;
  assert.equal(panel.failed, false);
  assert.equal(panel.media.hidden, false);
  assert.deepEqual(panel.media.srcs, ['/clips/slow.mp4'], 'no second request for a clip that was only slow');
  assert.equal(panel.media.loads, 0);
  panel.build();
  panel.update(0.1, { time: 0.5, playing: true, seek: true });
  assert.equal(panel.media.paused, false, 'the clip plays once its picture is there');
});

test('a try that runs out of time is made again, and the second try can succeed', async t => {
  withDocument(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const panel = quietPanel('late.mp4');
  const load = panel.preload(undefined, RETRY);
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(panel.failed, false, 'one slow try does not fail the clip');
  assert.equal(panel.media.srcs.length, 2, 'the address is given again');
  assert.equal(panel.media.loads, 1, 'and the element told to load it afresh');
  assert.equal(await settled(load), false);

  picture(panel.media);
  await load;
  assert.equal(panel.failed, false);
  assert.equal(panel.media.hidden, false);
});

test('a load error during the tries is retried; one after the last try fails the clip', async t => {
  withDocument(t);
  const warn = t.mock.method(console, 'warn', () => {});
  const panel = quietPanel('flaky.mp4');
  const load = panel.preload(undefined, RETRY);
  panel.media.dispatchEvent(new Event('error'));
  await flush();
  assert.equal(panel.failed, false, 'the first error is not the end');
  assert.equal(panel.media.srcs.length, 2);
  picture(panel.media);
  await load;
  assert.equal(panel.failed, false);
  assert.equal(warn.mock.callCount(), 0);

  panel.media.dispatchEvent(new Event('error'));
  assert.equal(panel.failed, true, 'a clip that breaks after it loaded is given up');
});

test('when every try fails the clip is given up with a notice and the cutscene goes on', async t => {
  withDocument(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const warn = t.mock.method(console, 'warn', () => {});
  const panel = quietPanel('gone.mp4');
  const load = panel.preload(undefined, RETRY);
  const element = panel.build();
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(panel.failed, false, 'one try is left');
  t.mock.timers.tick(1000);
  await load;

  assert.equal(panel.failed, true);
  assert.equal(panel.duration, undefined, 'the cutscene takes no length from a failed clip');
  assert.equal(panel.media.hidden, true);
  assert.equal(panel.media.paused, true);
  assert.equal(panel.placeholder.hidden, false, 'the "cannot play" notice is shown');
  assert.equal(panel.placeholder.textContent, 'cutscene.videoFailed');
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /skipped after 2 tries: \/clips\/gone\.mp4/);
  panel.update(0.1, { time: 0.5, playing: true, seek: true });
  assert.equal(panel.media.paused, true, 'a failed clip is never played');
  assert.ok(element);
});

test('leaving during the tries stops them without a notice', async t => {
  withDocument(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const warn = t.mock.method(console, 'warn', () => {});
  const controller = new AbortController();
  const panel = quietPanel('left.mp4');
  const load = panel.preload(controller.signal, RETRY);
  controller.abort();
  await load;
  assert.equal(panel.failed, false);
  assert.equal(warn.mock.callCount(), 0);
});

test('a clip that errors, or loads with no length, still fails', async t => {
  withDocument(t);
  const broken = new VideoPanel(clip('broken.mp4'), assetUrl);
  const load = broken.preload(undefined, FAST);
  broken.media.dispatchEvent(new Event('error'));
  await load;
  assert.equal(broken.failed, true);

  const empty = new VideoPanel(clip('empty.mp4'), assetUrl);
  const emptyLoad = empty.preload(undefined, FAST);
  empty.media.dispatchEvent(new Event('loadeddata'));
  await emptyLoad;
  assert.equal(empty.failed, true);
});

test('with a load window the clips behind the first ones start in turn and do not hold the start back', async t => {
  withDocument(t);
  const loads = new LoadWindow(1);
  const first = new VideoPanel(clip('a.mp4'), assetUrl, undefined, loads);
  const second = new VideoPanel(clip('b.mp4'), assetUrl, undefined, loads);
  const firstLoad = first.preload();
  const secondLoad = second.preload();
  assert.equal(first.media.src, '/clips/a.mp4');
  assert.equal(second.media.src, undefined, 'the second clip waits for its turn');
  assert.equal(await settled(secondLoad), true, 'and the start does not wait for it');
  assert.equal(await settled(firstLoad), false);

  Object.assign(first.media, { duration: 3, readyState: 3 });
  first.media.dispatchEvent(new Event('loadeddata'));
  await firstLoad;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(second.media.src, '/clips/b.mp4', 'a place was free once the first had its picture');
});

test('a clip whose cutscene ended while it waited is never fetched', async t => {
  withDocument(t);
  const loads = new LoadWindow(1);
  const controller = new AbortController();
  const first = new VideoPanel(clip('a.mp4'), assetUrl, undefined, loads);
  const second = new VideoPanel(clip('b.mp4'), assetUrl, undefined, loads);
  first.preload(controller.signal);
  second.preload(controller.signal);
  controller.abort();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(second.media.src, undefined);
});
