import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShotAudio, DEFAULT_VOICE_DELAY, DEFAULT_VOICE_TAIL } from '../web/js/cutscenes/logic/ShotAudioSpec.js';
import { SfxSchedule } from '../web/js/cutscenes/logic/SfxSchedule.js';
import { voiceShotDuration, stretchCaptions, captionsFor, followsVoice } from '../web/js/cutscenes/logic/VoiceTiming.js';
import { parseMusic, musicFade, musicVolume, Ducker } from '../web/js/cutscenes/logic/MusicMix.js';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('a shot without audio fields parses to no voice and no sfx', () => {
  assert.deepEqual(parseShotAudio({ id: 'a', type: 'image' }), { voice: null, sfx: [] });
});

test('voice fields get defaults and are validated', () => {
  const { voice } = parseShotAudio({ voice: 'a.mp3' });
  assert.deepEqual(voice, { src: 'a.mp3', volume: 1, delay: DEFAULT_VOICE_DELAY, tail: DEFAULT_VOICE_TAIL });
  assert.deepEqual(parseShotAudio({ voice: 'a.mp3', voiceVolume: 0.5, voiceDelay: 0, voiceTail: 2 }).voice,
    { src: 'a.mp3', volume: 0.5, delay: 0, tail: 2 });
  for (const bad of [{ voice: '' }, { voice: 3 }, { voice: 'a', voiceVolume: 2 }, { voice: 'a', voiceDelay: -1 }, { voice: 'a', voiceTail: 'x' }]) {
    assert.throws(() => parseShotAudio(bad), RangeError, JSON.stringify(bad));
  }
});

test('sfx cues are validated and sorted by time', () => {
  const { sfx } = parseShotAudio({ sfx: [{ src: 'b.ogg', at: 2 }, { src: 'a.ogg', at: 0.5, volume: 0.2 }] });
  assert.deepEqual(sfx.map(c => [c.src, c.at, c.volume]), [['a.ogg', 0.5, 0.2], ['b.ogg', 2, 0.8]]);
  for (const bad of [{ sfx: 'a.ogg' }, { sfx: [null] }, { sfx: [{ src: 'a' }] }, { sfx: [{ at: 1 }] },
    { sfx: [{ src: 'a', at: -1 }] }, { sfx: [{ src: 'a', at: 1, volume: 3 }] }]) {
    assert.throws(() => parseShotAudio(bad), RangeError, JSON.stringify(bad));
  }
});

test('sfx schedule fires each cue once, in order, and skips cues behind a jump', () => {
  const schedule = new SfxSchedule([{ at: 2, n: 'c' }, { at: 0, n: 'a' }, { at: 1, n: 'b' }]);
  schedule.reset(0);
  assert.deepEqual(schedule.due(0).map(c => c.n), ['a']);
  assert.deepEqual(schedule.due(0.5), []);
  assert.deepEqual(schedule.due(1.2).map(c => c.n), ['b']);
  assert.deepEqual(schedule.due(1.2), [], 'never twice');
  assert.deepEqual(schedule.due(5).map(c => c.n), ['c']);
  assert.equal(schedule.remaining, 0);

  schedule.reset(1.5); // a jump: the cue at 1 is behind us
  assert.equal(schedule.remaining, 1);
  assert.deepEqual(schedule.due(1.6), []);
  assert.deepEqual(schedule.due(2).map(c => c.n), ['c']);
  schedule.reset(9);
  assert.equal(schedule.remaining, 0);
  schedule.reset(2); // a cue exactly at the new time still plays
  assert.deepEqual(schedule.due(2).map(c => c.n), ['c']);
});

test('voice decides the length of a shot unless the script gives a duration', () => {
  const base = { delay: 0.3, tail: 0.5 };
  near(voiceShotDuration({ ...base, voiceSeconds: 23.16 }), 23.96);
  assert.equal(voiceShotDuration({ ...base, voiceSeconds: 23.16, explicit: 5 }), 5, 'duration wins, even if it cuts the voice');
  assert.equal(voiceShotDuration({ ...base, voiceSeconds: 2, intrinsic: 8 }), 8, 'a longer clip is not cut short');
  assert.equal(voiceShotDuration({ ...base, voiceSeconds: 20, intrinsic: 8 }), 20.8);
  assert.equal(voiceShotDuration({ ...base, voiceSeconds: undefined, fallback: 4 }), 4, 'a voice that did not load: fall back');
  assert.equal(voiceShotDuration({ ...base, voiceSeconds: NaN, fallback: 4 }), 4);
  assert.equal(voiceShotDuration({ ...base, voiceSeconds: 0, fallback: undefined }), undefined);
});

test('captions are stretched so the last line finishes with the voice', () => {
  const captions = { lines: ['ABCD', 'EFGHIJKL'], position: 'raised', holdSeconds: 9 };
  const stretched = stretchCaptions(captions, 12.2, { delay: 0.3 });
  assert.equal(stretched.position, 'raised');
  assert.equal(stretched.delaySeconds, 0.3);
  const [a, b] = stretched.lines;
  near(a.charSeconds, b.charSeconds); // same speed on every line
  near(b.text.length / a.text.length, 2);

  const tw = captionsFor(captions, 12.2, 0.3);
  near(tw.duration, 0.3 + 12.2, 1e-6);
  assert.equal(tw.lines[0].start, 0.3);
  assert.equal(tw.at(0.3).text, 'A');
  // a longer voice types slower
  assert.ok(captionsFor(captions, 24.4, 0.3).lines[0].perChar > tw.lines[0].perChar);
});

test('captions the script types by hand are left alone', () => {
  assert.equal(followsVoice({ lines: ['A'] }), true);
  assert.equal(followsVoice({ lines: ['A'], charSeconds: 0.1 }), false);
  assert.equal(followsVoice({ lines: ['A'], stretch: false }), false);
  const tw = captionsFor({ lines: ['AB'], charSeconds: 0.5, holdSeconds: 1 }, 30, 0.3);
  assert.equal(tw.duration, 2);
  // no voice length (load failed): same as before
  assert.equal(captionsFor({ lines: ['AB'], charSeconds: 0.5, holdSeconds: 1 }, undefined, 0).duration, 2);
  assert.equal(captionsFor({ lines: ['AB'], charSeconds: 0.5 }, undefined, 0).lines.length, 1);
  assert.throws(() => stretchCaptions({ lines: ['A'] }, 0), RangeError);
});

test('very short voices still give a typing speed above zero', () => {
  const tw = captionsFor({ lines: ['A'.repeat(500)] }, 0.1, 0);
  assert.ok(tw.lines[0].perChar >= 0.01);
});

test('music block gets defaults and rejects bad values', () => {
  assert.equal(parseMusic(undefined), null);
  assert.deepEqual(parseMusic({ src: 'm.ogg' }), { src: 'm.ogg', volume: 0.5, fadeIn: 1, fadeOut: 1.5, duck: 0.35, duckFade: 0.3, loop: true });
  for (const bad of [{}, { src: '' }, { src: 'm', volume: 1.5 }, { src: 'm', fadeIn: -1 }, { src: 'm', duck: 2 }, { src: 'm', loop: 'yes' }]) {
    assert.throws(() => parseMusic(bad), RangeError, JSON.stringify(bad));
  }
});

test('music fades in at the start and out at the end', () => {
  const music = parseMusic({ src: 'm', fadeIn: 2, fadeOut: 4 });
  assert.equal(musicFade(0, 20, music), 0);
  near(musicFade(1, 20, music), 0.5);
  assert.equal(musicFade(10, 20, music), 1);
  near(musicFade(18, 20, music), 0.5);
  assert.equal(musicFade(20, 20, music), 0);
  assert.equal(musicFade(25, 20, music), 0);
  assert.equal(musicFade(0, 20, parseMusic({ src: 'm', fadeIn: 0, fadeOut: 0 })), 1);
  near(musicVolume(10, 20, music, 0.5), 0.25);
});

test('ducking glides down while someone speaks and back up afterwards', () => {
  const ducker = new Ducker(parseMusic({ src: 'm', duck: 0.2, duckFade: 0.4 }));
  assert.equal(ducker.level, 1);
  near(ducker.step(0.2, true), 0.6); // half of the 0.8 drop in half of the fade time
  assert.equal(ducker.step(0.2, true), 0.2);
  assert.equal(ducker.step(5, true), 0.2, 'stays at the floor');
  near(ducker.step(0.2, false), 0.6);
  assert.equal(ducker.step(1, false), 1);
  assert.equal(new Ducker({ duck: 0.5, duckFade: 0 }).step(0.001, true), 0.5, 'no fade: immediate');
});

test('a voiced shot needs no duration or captions in the script', () => {
  const timeline = new CutsceneTimeline({ music: { src: 'm.ogg' }, shots: [{ id: 'a', type: 'image', voice: 'v.mp3' }] });
  assert.equal(timeline.music.src, 'm.ogg');
  timeline.resolveDurations(() => 7.5);
  assert.equal(timeline.duration, 7.5);
  assert.throws(() => new CutsceneTimeline({ music: { src: '' }, shots: [{ id: 'a', type: 'image', duration: 1 }] }), RangeError);
  assert.equal(new CutsceneTimeline({ shots: [{ id: 'a', type: 'image', duration: 1 }] }).music, null);
});

test('retimed captions move the caption starts the timeline reports', () => {
  const timeline = new CutsceneTimeline({ shots: [{ id: 'a', type: 'image', voice: 'v.mp3', captions: { lines: ['AAAA', 'BBBB'] } }] });
  timeline.replaceCaptions(0, captionsFor({ lines: ['AAAA', 'BBBB'] }, 10, 0.3));
  timeline.resolveDurations(() => 10.8);
  assert.equal(timeline.captionStarts.length, 2);
  assert.equal(timeline.captionStarts[0], 0.3);
  assert.ok(timeline.captionStarts[1] > 4 && timeline.captionStarts[1] < 7);
});
