import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCutscene } from '../web/js/cutscenes/CutsceneLoader.js';
import { createShotTypes } from '../web/js/cutscenes/playCutscene.js';
import { Shot } from '../web/js/cutscenes/Shot.js';
import { VideoShot } from '../web/js/cutscenes/VideoShot.js';
import { parseVideo, videoDuration, videoTime } from '../web/js/cutscenes/logic/VideoTiming.js';

test('video options default to one muted pass and validate the asset path and flags', () => {
  assert.deepEqual(parseVideo({ video: 'clip.webm' }), { video: 'clip.webm', loop: false, muted: true });
  assert.deepEqual(parseVideo({ video: 'scene/clip.mp4', loop: true, muted: false }), {
    video: 'scene/clip.mp4', loop: true, muted: false,
  });
  for (const spec of [{}, { video: '' }, { video: '   ' }, { video: 42 }]) {
    assert.throws(() => parseVideo(spec), /needs a video path/);
  }
  assert.throws(() => parseVideo({ video: 'clip.webm', muted: 'false' }), TypeError);
  assert.throws(() => parseVideo({ video: 'clip.webm', loop: null }), TypeError);
  const shot = createShotTypes().create({ type: 'video', video: 'clip.webm' }, { assetUrl: file => '/cut/' + file });
  assert.ok(shot instanceof Shot && shot instanceof VideoShot);
  assert.equal(shot.panel.src, '/cut/clip.webm');
});

test('video duration prefers the script, then loaded clips, then captions or a finite fallback', () => {
  assert.equal(videoDuration({ duration: 3 }, 4, 8), 3);
  assert.equal(videoDuration({}, 2, 4, 7), 7);
  assert.equal(videoDuration({}, 4, undefined, Infinity, NaN, 0), 4);
  assert.equal(videoDuration({}, undefined, undefined), 2);
  assert.equal(videoTime(7, 3, true), 1);
  assert.equal(videoTime(7, 3, false), 3);
});

class Element extends EventTarget {
  children = [];
  append(...children) { this.children.push(...children); }
  pause() { this.paused = true; }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  removeAttribute(name) { delete this[name]; }
  load() {}
}

test('registered video and split shots resolve the timeline from simulated media and handle a failed clip', async t => {
  const document = {
    createElement: () => new Element(),
  };
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ shots: [
      { id: 'single', type: 'video', video: 'ok.webm', captions: { lines: ['A', 'B'], holdSeconds: 0.1 } },
      { id: 'split', type: 'split', left: { video: 'left.webm' }, right: { video: 'right.webm' } },
      { id: 'broken', type: 'video', video: 'missing.webm' },
      { id: 'mixed', type: 'split', duration: 1, left: { image: 'still.webp' }, right: { video: 'other.webm' } },
      { id: 'end', type: 'title', duration: 1, captions: { lines: ['C'] } },
    ] }),
  }));
  const { timeline } = await loadCutscene('fixture');
  const types = createShotTypes();
  const shots = timeline.entries.map(({ spec }) => types.create(spec, { assetUrl: file => file, retry: { attempts: 1 } }));
  assert.deepEqual(shots[3].pictures, ['still.webp']);
  globalThis.document = document;
  t.after(() => { delete globalThis.document; });
  const preload = shots.map(shot => shot.preload());
  for (const [panel, seconds] of [
    [shots[0].panel, 7], [shots[1].panels.left, 2], [shots[1].panels.right, 3],
    [shots[2].panel, null], [shots[3].panels.right, 5],
  ]) {
    Object.assign(panel.media, { duration: seconds, readyState: 2, paused: true, currentTime: 0 });
    panel.media.dispatchEvent(new Event(seconds ? 'loadeddata' : 'error'));
  }
  await Promise.all(preload);
  timeline.resolveDurations(entry => shots[entry.index].resolveDuration(entry.initialDuration));
  assert.equal(timeline.startOf('split'), 7);
  assert.equal(timeline.startOf('broken'), 10);
  assert.equal(timeline.startOf('mixed'), 12);
  assert.equal(timeline.startOf('end'), 13);
  const secondCaption = timeline.captionTime(0, 1);
  assert.ok(secondCaption > 0 && secondCaption < 1);
  assert.equal(timeline.captionTime(secondCaption + 0.05, -1), 0);
  assert.equal(timeline.captionTime(secondCaption + 0.05, 1), 13);
  assert.equal(timeline.captionTime(13.1, -1), secondCaption);

  const [placeholder, media] = shots[2].build().children;
  assert.equal(placeholder.hidden, false);
  assert.equal(media.hidden, true);
  shots[2].update(0.5, { time: 1, playing: true, seek: true });
  assert.equal(media.paused, true);
  const [healthyPlaceholder, healthyMedia] = shots[0].build().children;
  assert.equal(healthyPlaceholder.hidden, true);
  shots[0].update(0.5, { time: 3, playing: false, seek: true });
  assert.equal(healthyMedia.currentTime, 3);
  assert.equal(healthyMedia.paused, true);
  for (const shot of shots) shot.dispose();
});
