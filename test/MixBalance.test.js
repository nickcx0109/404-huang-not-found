import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MUSIC_LEVELS, MusicDirector } from '../web/js/audio/music/logic/MusicDirector.js';
import { MusicPlaylist } from '../web/js/audio/music/logic/MusicPlaylist.js';
import { VolumeCurve } from '../web/js/audio/VolumeCurve.js';
import { WebAudioOutput } from '../web/js/audio/WebAudioOutput.js';
import { Settings } from '../web/js/core/Settings.js';

// Measured with ffmpeg ebur128 (see web/assets/music/CREDITS.md): every track is mastered to -20 LUFS and its
// loudest moments reach about -16.3 LUFS; the pistol's loudest moment is -9.7 LUFS.
const MUSIC_LOUDEST_LUFS = -16.3;
const PISTOL_LOUDEST_LUFS = -9.7;
const db = gain => 20 * Math.log10(gain);

const tracksJson = JSON.parse(readFileSync(new URL('../web/assets/music/tracks.json', import.meta.url), 'utf8'));
const playlist = MusicPlaylist.parse(tracksJson);
const curve = new VolumeCurve();
const defaults = key => new Settings().get(key);
const levels = ['ch1', 'ch2', 'ch3', 'ch3_2f', 'ch3_roof'];

test('the music gain in tracks.json brings the loudest music to about 80% of a pistol shot', () => {
  for (const level of levels) {
    const loudest = MUSIC_LOUDEST_LUFS + db(playlist.levelTrack(level).volume);
    const share = 10 ** ((loudest - PISTOL_LOUDEST_LUFS) / 20);
    assert.ok(share > 0.7 && share < 0.9, `${level}: ${(share * 100).toFixed(0)}% of a pistol shot`);
  }
});

test('the gain is applied once: a level track is the playlist gain, and the director adds no second boost', () => {
  assert.equal(playlist.gain, tracksJson.gain);
  const director = new MusicDirector(playlist, { level: 'ch1' });
  const playing = director.decide({ state: 'playing', locked: true });
  assert.equal(playing.level, playlist.levelTrack('ch1').volume * MUSIC_LEVELS.playing);
  assert.equal(playing.level, playlist.gain * (tracksJson.volume?.[tracksJson.levels.ch1] ?? 1), 'not gain squared');
  assert.equal(director.decide({ state: 'playing', locked: false }).level, playing.level * MUSIC_LEVELS.paused, 'paused turns down only once');
});

test('the main menu track stays clearly audible and no louder than the level music', () => {
  const menu = new MusicDirector(playlist, { level: 'ch1' }).decide({ state: 'lobby', locked: false }).level;
  const level = new MusicDirector(playlist, { level: 'ch1' }).decide({ state: 'playing', locked: true }).level;
  assert.ok(menu <= level);
  assert.ok(db(menu / level) > -6, `menu is ${db(menu / level).toFixed(1)} dB under the level music`);
});

test('default sliders: music at full, effects below it, and the output buses add no second reduction', t => {
  assert.ok(defaults('musicVolume') >= defaults('effectsVolume'));
  const created = [];
  const node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 } });
  globalThis.AudioContext = class {
    constructor() { created.push(this); this.destination = {}; this.state = 'running'; }
    createGain() { return node(); }
    get sampleRate() { return 8; }
    createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    suspend() {}
    resume() {}
    close() {}
  };
  t.after(() => { delete globalThis.AudioContext; });
  const settings = { get: key => new Settings().get(key), onChange: () => () => {} };
  const output = new WebAudioOutput({ manifestUrl: null, settings });
  output.unlock();
  assert.equal(output.synth.output.gain.value, curve.gain(defaults('effectsVolume')), 'effects bus = slider curve only');
  assert.equal(output.priority.gain.value, curve.gain(defaults('effectsVolume')));
  assert.equal(output.music.gain.value, curve.gain(defaults('musicVolume')), 'music bus = slider curve only');
  output.dispose();
});
