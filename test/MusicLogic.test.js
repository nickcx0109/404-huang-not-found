import test from 'node:test';
import assert from 'node:assert/strict';
import { MusicPlaylist } from '../web/js/audio/music/logic/MusicPlaylist.js';
import { MusicDirector, MUSIC_LEVELS } from '../web/js/audio/music/logic/MusicDirector.js';
import { MusicMixer, equalPower } from '../web/js/audio/music/logic/MusicMixer.js';

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} ≈ ${expected}`);

const playlist = () => MusicPlaylist.parse({
  menu: 'menu.ogg',
  levels: { ch1: 'forest.ogg', ch2: 'city.ogg', ch3: 'hq.ogg', ch3_roof: 'hq.ogg' },
  fallback: 'city.ogg',
  volume: { 'menu.ogg': 0.5 },
});

test('the playlist picks a track for the menu and each level, with a fallback', () => {
  const list = playlist();
  assert.deepEqual(list.menuTrack(), { src: 'menu.ogg', volume: 0.5 });
  assert.deepEqual(list.levelTrack('ch1'), { src: 'forest.ogg', volume: 1 });
  assert.deepEqual(list.levelTrack('ch3_roof'), list.levelTrack('ch3'), 'slots may share a file');
  assert.deepEqual(list.levelTrack('mood'), { src: 'city.ogg', volume: 1 });
  assert.deepEqual(list.files, ['menu.ogg', 'forest.ogg', 'city.ogg', 'hq.ogg']);
  assert.equal(list.fadeSeconds, 2);
  const bare = MusicPlaylist.parse({ levels: { ch1: 'forest.ogg' } });
  assert.equal(bare.menuTrack(), null);
  assert.equal(bare.levelTrack('ch2'), null, 'no fallback: no music');
});

test('the playlist rejects broken tracks.json entries', () => {
  for (const bad of [null, [], { menu: 3 }, { levels: [] }, { levels: { ch1: '' } }, { volume: { 'a.ogg': 2 } }, { fadeSeconds: -1 }]) {
    assert.throws(() => MusicPlaylist.parse(bad), TypeError, JSON.stringify(bad));
  }
});

test('the playlist may name a boss track; without one there is none', () => {
  const list = MusicPlaylist.parse({ levels: { ch3_roof: 'hq.ogg' }, boss: 'boss.ogg', volume: { 'boss.ogg': 0.8 } });
  assert.deepEqual(list.bossTrack(), { src: 'boss.ogg', volume: 0.8 });
  assert.deepEqual(list.files, ['hq.ogg', 'boss.ogg']);
  assert.equal(playlist().bossTrack(), null);
  assert.throws(() => MusicPlaylist.parse({ boss: '' }), TypeError);
});

test('a playlist gain makes all music louder at once, on top of each file\'s volume', () => {
  const list = MusicPlaylist.parse({ menu: 'menu.ogg', levels: { ch1: 'forest.ogg' }, boss: 'boss.ogg', volume: { 'menu.ogg': 0.5 }, gain: 2 });
  assert.deepEqual(list.menuTrack(), { src: 'menu.ogg', volume: 1 });
  assert.deepEqual(list.levelTrack('ch1'), { src: 'forest.ogg', volume: 2 });
  assert.deepEqual(list.bossTrack(), { src: 'boss.ogg', volume: 2 });
  assert.equal(playlist().gain, 1, 'no gain: the files as they are');
  for (const gain of [0, -1, 'loud', Infinity]) assert.throws(() => MusicPlaylist.parse({ gain }), TypeError, String(gain));
  const director = new MusicDirector(list, { level: 'ch1' });
  assert.equal(director.decide({ state: 'playing', locked: true }).level, 2);
  assert.equal(director.decide({ state: 'playing', locked: false }).level, 2 * MUSIC_LEVELS.paused);
});

test('the director plays the menu track before the game and the level track during it', () => {
  const director = new MusicDirector(playlist(), { level: 'ch1' });
  for (const state of ['lobby', 'team-lobby', 'hero-select', 'starting', null]) {
    const { track, level } = director.decide({ state, locked: false });
    assert.equal(track.src, 'menu.ogg', String(state));
    near(level, MUSIC_LEVELS.menu * 0.5);
  }
  assert.deepEqual(director.decide({ state: 'playing', locked: true }), { track: { src: 'forest.ogg', volume: 1 }, level: 1 });
});

test('the director turns the level track down for pause, being down and the result screens', () => {
  const director = new MusicDirector(playlist(), { level: 'ch2' });
  const level = status => director.decide(status).level;
  assert.equal(level({ state: 'playing', locked: false }), MUSIC_LEVELS.paused);
  assert.equal(level({ state: 'wave-break', locked: false }), MUSIC_LEVELS.paused);
  assert.equal(level({ state: 'playing', locked: true, down: true }), MUSIC_LEVELS.down);
  assert.equal(level({ state: 'game-over', locked: false }), MUSIC_LEVELS.gameOver);
  assert.equal(level({ state: 'victory', locked: false }), MUSIC_LEVELS.victory);
  assert.ok(MUSIC_LEVELS.paused < 1 && MUSIC_LEVELS.down < 1 && MUSIC_LEVELS.gameOver < 1);
  assert.equal(director.decide({ state: 'game-over', locked: false }).track.src, 'city.ogg');
});

test('a cutscene over the game (the next chapter\'s, the ending) silences the game music: the cutscene has its own', () => {
  const director = new MusicDirector(playlist(), { level: 'ch1' });
  for (const state of ['victory', 'playing', 'lobby']) {
    assert.deepEqual(director.decide({ state, locked: false, cutscene: true }), { track: null, level: 0 }, state);
  }
  assert.equal(director.decide({ state: 'victory', locked: false, cutscene: false }).track.src, 'forest.ogg');
});

test('arriving from the previous level, the start screen already plays the level track', () => {
  const director = new MusicDirector(playlist(), { level: 'ch3', menuInLobby: false });
  assert.equal(director.decide({ state: 'lobby', locked: false }).track.src, 'hq.ogg');
});

test('once the boss is up its track replaces the level track, with the same turn-downs', () => {
  const director = new MusicDirector(MusicPlaylist.parse({ menu: 'menu.ogg', levels: { ch3_roof: 'hq.ogg' }, boss: 'boss.ogg' }),
    { level: 'ch3_roof' });
  assert.equal(director.decide({ state: 'playing', locked: true }).track.src, 'hq.ogg');
  assert.deepEqual(director.decide({ state: 'playing', locked: true, boss: true }), { track: { src: 'boss.ogg', volume: 1 }, level: 1 });
  assert.equal(director.decide({ state: 'playing', locked: false, boss: true }).level, MUSIC_LEVELS.paused);
  assert.equal(director.decide({ state: 'victory', locked: false, boss: true }).track.src, 'boss.ogg');
  assert.deepEqual(director.decide({ state: 'playing', locked: true, boss: true, cutscene: true }), { track: null, level: 0 });
  assert.equal(new MusicDirector(playlist(), { level: 'ch3' }).decide({ state: 'playing', locked: true, boss: true }).track.src, 'hq.ogg',
    'no boss track: the level track keeps playing');
});

test('a level without music and without a fallback is silent', () => {
  const director = new MusicDirector(MusicPlaylist.parse({ menu: 'menu.ogg' }), { level: 'test' });
  assert.deepEqual(director.decide({ state: 'playing', locked: true }), { track: null, level: 0 });
});

test('equal-power fades: 0 silent, 1 full, two crossing fades keep the same power', () => {
  assert.equal(equalPower(0), 0);
  assert.equal(equalPower(1), 1);
  for (const fade of [0.1, 0.25, 0.5, 0.9]) near(equalPower(fade) ** 2 + equalPower(1 - fade) ** 2, 1);
});

test('the mixer fades the first track in over fadeSeconds', () => {
  const mixer = new MusicMixer({ fadeSeconds: 2 });
  assert.deepEqual(mixer.update(0, { key: 'a', level: 0.8 }), [{ key: 'a', gain: 0 }]);
  near(mixer.update(1, { key: 'a', level: 0.8 })[0].gain, 0.8 * equalPower(0.5));
  near(mixer.update(1, { key: 'a', level: 0.8 })[0].gain, 0.8);
  near(mixer.update(5, { key: 'a', level: 0.8 })[0].gain, 0.8, 'stays put');
});

test('changing track cross-fades: the old one goes out while the new one comes in, then is dropped', () => {
  const mixer = new MusicMixer({ fadeSeconds: 2 });
  mixer.update(2, { key: 'menu', level: 1 });
  const half = mixer.update(1, { key: 'ch1', level: 1 });
  assert.deepEqual(half.map(v => v.key), ['menu', 'ch1']);
  near(half[0].gain ** 2 + half[1].gain ** 2, 1, 'same power half way');
  assert.deepEqual(mixer.update(1, { key: 'ch1', level: 1 }), [{ key: 'ch1', gain: 1 }]);
});

test('a track whose file is still loading waits before fading in', () => {
  const mixer = new MusicMixer({ fadeSeconds: 2 });
  let loaded = false;
  const ready = () => loaded;
  assert.deepEqual(mixer.update(5, { key: 'a', level: 1 }, ready), [{ key: 'a', gain: 0 }]);
  loaded = true;
  near(mixer.update(1, { key: 'a', level: 1 }, ready)[0].gain, equalPower(0.5));
});

test('going back to a track that is still fading out turns it around instead of starting it again', () => {
  const mixer = new MusicMixer({ fadeSeconds: 2 });
  mixer.update(2, { key: 'a', level: 1 });
  mixer.update(1, { key: 'b', level: 1 });
  const back = mixer.update(0.5, { key: 'a', level: 1 });
  assert.equal(back.filter(v => v.key === 'a').length, 1);
  near(back.find(v => v.key === 'a').gain, equalPower(0.75));
});

test('a new level on the same track glides over levelSeconds; null fades everything out', () => {
  const mixer = new MusicMixer({ fadeSeconds: 2, levelSeconds: 0.5 });
  mixer.update(2, { key: 'a', level: 1 });
  near(mixer.update(0.25, { key: 'a', level: 0.35 })[0].gain, 0.5);
  near(mixer.update(0.25, { key: 'a', level: 0.35 })[0].gain, 0.35);
  near(mixer.update(1, null)[0].gain, 0.35 * equalPower(0.5));
  assert.deepEqual(mixer.update(1, null), []);
});
