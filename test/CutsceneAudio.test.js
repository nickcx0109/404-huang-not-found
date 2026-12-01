import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioClip } from '../web/js/cutscenes/AudioClip.js';
import { ShotAudio } from '../web/js/cutscenes/ShotAudio.js';
import { CutscenePlayer } from '../web/js/cutscenes/CutscenePlayer.js';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';
import { FakeElement, installFakeDom } from './support/FakeDom.js';

const assetUrl = file => file;

function world(t) {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  return dom;
}

test('an audio clip reports the length of the file it loaded', async t => {
  const dom = world(t);
  dom.media['v.mp3'] = 12.5;
  const clip = new AudioClip('v.mp3');
  await clip.preload();
  assert.equal(clip.failed, false);
  assert.equal(clip.duration, 12.5);
  clip.play(3, 0.7);
  assert.deepEqual(dom.audios[0].plays, [{ at: 3, volume: 0.7, file: 'v.mp3' }]);
  clip.play(99); // past the end: nothing to play
  assert.equal(dom.audios[0].plays.length, 1);
  clip.stop();
  assert.equal(dom.audios[0].paused, true);
});

test('a missing audio file fails quietly and stays silent', async t => {
  const dom = world(t);
  const clip = new AudioClip('nope.mp3');
  await clip.preload();
  assert.equal(clip.failed, true);
  assert.equal(clip.duration, undefined);
  clip.play(0);
  assert.equal(dom.audios[0].plays.length, 0);
});

test('an audio file that never answers is given up after the load timeout', async t => {
  const dom = world(t);
  dom.media['slow.mp3'] = 5;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clip = new AudioClip('x.mp3');
  dom.audios.length = 0;
  const originalCreate = document.createElement;
  document.createElement = tag => {
    const element = originalCreate(tag);
    Object.defineProperty(element, 'src', { set() {} }); // the request is never answered
    return element;
  };
  const loading = clip.preload();
  t.mock.timers.tick(4000);
  await loading;
  assert.equal(clip.failed, true);
});

test('sound refused before a click stays blocked, then starts from the right place after one', async t => {
  const dom = world(t);
  dom.media['v.mp3'] = 10;
  const clip = new AudioClip('v.mp3');
  await clip.preload();
  dom.refuse = true;
  clip.play(1);
  await Promise.resolve();
  assert.equal(clip.blocked, true);
  assert.equal(clip.failed, false, 'a refusal is not a failure');
  dom.refuse = false;
  clip.resume(4);
  assert.deepEqual(dom.audios[0].plays, [{ at: 4, volume: 1, file: 'v.mp3' }]);
  clip.stop();
  clip.resume(6); // stopped clips are not woken up
  assert.equal(dom.audios[0].plays.length, 1);
});

test('shot audio starts the voice after its delay and each effect once at its time', async t => {
  const dom = world(t);
  dom.media = { 'v.mp3': 4, 'a.ogg': 1, 'b.ogg': 1 };
  const audio = new ShotAudio({ voice: 'v.mp3', voiceDelay: 0.5, sfx: [{ src: 'b.ogg', at: 2 }, { src: 'a.ogg', at: 0 }] }, assetUrl);
  await audio.preload();
  assert.equal(audio.voiceSeconds, 4);
  assert.equal(audio.failed, false);
  audio.restart(0);
  const played = () => dom.audios.flatMap(a => a.plays.map(p => p.file)).sort();
  audio.update(0);
  assert.deepEqual(played(), ['a.ogg']);
  audio.update(0.4);
  assert.equal(audio.voiceActive(0.4), false);
  audio.update(0.6);
  assert.deepEqual(played(), ['a.ogg', 'v.mp3']);
  assert.equal(audio.voiceActive(0.6), true);
  assert.equal(audio.voiceActive(4.6), false);
  audio.update(2.1);
  audio.update(2.2);
  assert.deepEqual(played(), ['a.ogg', 'b.ogg', 'v.mp3']);

  audio.update(3, { playing: false }); // a frozen frame makes no sound
  audio.stop();
  assert.ok(dom.audios.every(a => a.paused));
  // jump into the middle of the voice: it starts from where it should be, and the passed effects stay quiet
  audio.restart(2.5);
  audio.update(2.5);
  const voice = dom.audios.find(a => a.loaded === 'v.mp3');
  assert.equal(voice.plays.at(-1).at, 2);
  assert.equal(dom.audios.find(a => a.loaded === 'b.ogg').plays.length, 1);
});

test('a shot without audio fields makes no audio elements and keeps its length', t => {
  const dom = world(t);
  const audio = new ShotAudio({ type: 'image', duration: 3 }, assetUrl);
  assert.equal(audio.clips.length, 0);
  assert.equal(audio.resolveDuration(3), 3);
  assert.equal(audio.retimedCaptions({ lines: ['A'] }), null);
  audio.restart(0);
  audio.update(1);
  audio.stop();
  assert.equal(dom.audios.length, 0);
});

function makePlayer(script, dom) {
  const timeline = new CutsceneTimeline(script);
  const stage = new FakeElement('stage', dom);
  return { player: new CutscenePlayer(stage, timeline, createShotTypes(), { assetUrl }), timeline, stage };
}

test('a voiced shot lasts as long as its voice, its captions follow it, and the music is ducked', async t => {
  const dom = world(t);
  dom.media = { 'v.mp3': 4, 'm.ogg': 30 };
  const { player, timeline } = makePlayer({
    music: { src: 'm.ogg', volume: 0.6, duck: 0.5, duckFade: 0.2, fadeIn: 0, fadeOut: 0 },
    shots: [
      { id: 'talk', type: 'title', voice: 'v.mp3', voiceDelay: 0.5, voiceTail: 0.5, captions: { lines: ['ABCDEFGH'] } },
      { id: 'quiet', type: 'title', duration: 1 },
    ],
  }, dom);
  await player.preload();
  assert.equal(timeline.entries[0].duration, 5);
  assert.equal(timeline.entries[1].start, 5);
  const tw = timeline.entries[0].captions;
  assert.ok(Math.abs(tw.duration - 4.5) < 1e-6, 'captions end when the voice does');

  const done = player.play();
  const music = dom.audios.find(a => a.loaded === 'm.ogg');
  const voice = dom.audios.find(a => a.loaded === 'v.mp3');
  dom.advance(0.2);
  assert.equal(voice.plays.length, 0, 'the voice waits for its delay');
  assert.equal(music.plays.length, 1);
  dom.advance(1);
  assert.equal(voice.plays.length, 1);
  assert.ok(music.volume < 0.35, `music ducked to ${music.volume}`);
  dom.advance(4);
  assert.equal(music.volume > 0.55, true, 'back up after the voice');
  dom.advance(2);
  assert.equal(await done, 'ended');
  assert.ok(dom.audios.every(a => a.paused), 'everything is stopped at the end');
});

test('skipping stops the voice and the music at once', async t => {
  const dom = world(t);
  dom.media = { 'v.mp3': 10, 'm.ogg': 30, 's.ogg': 2 };
  const { player } = makePlayer({
    music: { src: 'm.ogg' },
    shots: [{ id: 'a', type: 'title', voice: 'v.mp3', voiceDelay: 0, sfx: [{ src: 's.ogg', at: 0 }], captions: { lines: ['AB'] } }],
  }, dom);
  await player.preload();
  const done = player.play();
  dom.advance(0.5);
  assert.ok(dom.audios.some(a => !a.paused), 'something is playing');
  player.skip();
  assert.equal(await done, 'skipped');
  assert.ok(dom.audios.every(a => a.paused));
  dom.advance(1);
  assert.ok(dom.audios.every(a => a.paused), 'nothing starts again');
});

test('when the voice, an effect and the music all fail to load, the timeline still runs on its own timing', async t => {
  const dom = world(t);
  dom.media = {};
  const { player, timeline, stage } = makePlayer({
    music: { src: 'gone.ogg' },
    shots: [
      { id: 'a', type: 'title', voice: 'gone.mp3', sfx: [{ src: 'gone2.ogg', at: 0.1 }], captions: { lines: ['ABCD'], charSeconds: 0.1, holdSeconds: 0.5 } },
      { id: 'b', type: 'title', duration: 1 },
    ],
  }, dom);
  await player.preload();
  const original = 0.4 + 0.5 + 0.8; // typed + held + the usual caption tail
  assert.ok(Math.abs(timeline.entries[0].duration - original) < 1e-6, `fell back to the caption length, got ${timeline.entries[0].duration}`);
  const done = player.play();
  dom.advance(0.3);
  const note = stage.findAll('cs-shot')[0]?.findAll('cs-audio-fail');
  assert.equal(note.length, 1, 'the failure is shown');
  assert.match(note[0].textContent, /音檔/);
  dom.advance(3);
  assert.equal(await done, 'ended');
  assert.ok(dom.audios.every(a => a.plays.length === 0));
});

test('jumping to the next caption restarts the voice at that point', async t => {
  const dom = world(t);
  dom.media = { 'v.mp3': 8 };
  const { player, timeline } = makePlayer({
    shots: [{ id: 'a', type: 'title', voice: 'v.mp3', voiceDelay: 0, captions: { lines: ['AAAA', 'BBBB'] } }],
  }, dom);
  await player.preload();
  const done = player.play();
  dom.advance(0.2);
  const voice = dom.audios[0];
  assert.equal(voice.plays.length, 1);
  assert.equal(player.navigateCaption(1), true);
  const second = timeline.entries[0].captions.lines[1].start;
  assert.equal(voice.plays.length, 2);
  assert.ok(Math.abs(voice.plays.at(-1).at - second) < 0.1, `restarted at ${voice.plays.at(-1).at}, expected ≈ ${second}`);
  player.skip();
  await done;
});
