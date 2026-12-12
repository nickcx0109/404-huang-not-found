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
  removeAttribute() {}
  load() {}
}

const withDocument = t => {
  globalThis.document = { createElement: () => new Media() };
  t.after(() => { delete globalThis.document; });
};
const clip = file => ({ video: file });
const assetUrl = file => `/clips/${file}`;
const settled = async promise => {
  let done = false;
  promise.then(() => { done = true; });
  await new Promise(resolve => setImmediate(resolve));
  return done;
};

test('a clip that is slow past the timeout is not given up: it plays once its first picture arrives', async t => {
  withDocument(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const panel = new VideoPanel(clip('slow.mp4'), assetUrl);
  const load = panel.preload();
  assert.equal(panel.media.src, '/clips/slow.mp4');
  assert.equal(await settled(load), false);

  t.mock.timers.tick(8000);
  assert.equal(await settled(load), true, 'the start does not wait for ever');
  assert.equal(panel.failed, false, 'a clip that is late has not failed');
  assert.equal(panel.media.hidden, false);

  // the data comes in after the cutscene has started
  Object.assign(panel.media, { duration: 5, readyState: 3 });
  panel.media.dispatchEvent(new Event('loadeddata'));
  panel.build();
  panel.update(0.1, { time: 0.5, playing: true, seek: true });
  assert.equal(panel.failed, false);
  assert.equal(panel.media.paused, false);
});

test('a clip that errors, or loads with no length, still fails', async t => {
  withDocument(t);
  const broken = new VideoPanel(clip('broken.mp4'), assetUrl);
  const load = broken.preload();
  broken.media.dispatchEvent(new Event('error'));
  await load;
  assert.equal(broken.failed, true);

  const empty = new VideoPanel(clip('empty.mp4'), assetUrl);
  const emptyLoad = empty.preload();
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
