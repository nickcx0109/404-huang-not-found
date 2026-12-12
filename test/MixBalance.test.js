import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EFFECTS_TRIM } from '../web/js/audio/EffectsTrim.js';
import { MUSIC_LEVELS } from '../web/js/audio/music/logic/MusicDirector.js';
import { MusicPlaylist } from '../web/js/audio/music/logic/MusicPlaylist.js';
import { VolumeCurve } from '../web/js/audio/VolumeCurve.js';
import { Settings } from '../web/js/core/Settings.js';

// Measured with ffmpeg ebur128 (music: integrated LUFS; guns: sample peak dBFS and the integrated LUFS of the
// shot repeated at its fire rate for a few seconds). See docs/tech/ARCHITECTURE.md "Music and effects balance".
const MUSIC_LUFS = { 'zombies-are-coming.ogg': -20.0, 'empty-city.ogg': -20.1, 'bio-hazard-stage.ogg': -20.0, 'tragic-ambient-main-menu.ogg': -20.1 };
const GUN_PEAK = { pistol: -0.5, revolver: -0.5, rifle: -0.9, shotgun: -2.8, smg: -1.0 };
const GUN_SUSTAINED = { rifle: -7.8, smg: -8.1 };
const LIMITER_KNEE_START = -5; // threshold -4, knee 2
const db = gain => 20 * Math.log10(gain);

const playlist = MusicPlaylist.parse(JSON.parse(readFileSync(new URL('../web/assets/music/tracks.json', import.meta.url), 'utf8')));
const curve = new VolumeCurve();
const defaults = new Settings().get.bind(new Settings());
const effectsDb = db(curve.gain(defaults('effectsVolume')) * EFFECTS_TRIM);
const musicDb = (track, situation) => MUSIC_LUFS[track.src] + db(curve.gain(defaults('musicVolume')) * MUSIC_LEVELS[situation] * track.volume);

test('the music default is not below the effects default', () => {
  assert.ok(defaults('musicVolume') >= defaults('effectsVolume'));
});

test('level music sits 10 to 14 dB under every gunshot peak', () => {
  for (const level of ['ch1', 'ch2', 'ch3']) {
    const music = musicDb(playlist.levelTrack(level), 'playing');
    for (const [gun, peak] of Object.entries(GUN_PEAK)) {
      const gap = peak + effectsDb - music;
      assert.ok(gap >= 10 && gap <= 14.2, `${level} vs ${gun}: ${gap.toFixed(1)} dB`);
    }
  }
});

test('level music sits 6 to 9 dB under sustained rifle and SMG fire', () => {
  const music = musicDb(playlist.levelTrack('ch1'), 'playing');
  for (const [gun, loudness] of Object.entries(GUN_SUSTAINED)) {
    const gap = loudness + effectsDb - music;
    assert.ok(gap >= 6 && gap <= 9, `${gun}: ${gap.toFixed(1)} dB`);
  }
});

test('a gunshot stays under the limiter knee, so it does not duck the music', () => {
  for (const [gun, peak] of Object.entries(GUN_PEAK)) assert.ok(peak + effectsDb < LIMITER_KNEE_START, gun);
});

test('the main menu music stays clearly audible and no louder than the level music', () => {
  const menu = musicDb(playlist.menuTrack(), 'menu');
  assert.ok(menu <= musicDb(playlist.levelTrack('ch1'), 'playing'));
  assert.ok(menu >= -25);
});
