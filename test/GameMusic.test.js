import test from 'node:test';
import assert from 'node:assert/strict';
import { GameMusic } from '../web/js/audio/music/GameMusic.js';

const TRACKS = { menu: 'menu.ogg', levels: { ch1: 'forest.ogg' }, fadeSeconds: 2 };

function fakeOutput() {
  const sources = [];
  const node = extra => ({ connections: [], connect(target) { this.connections.push(target); },
    disconnect() { this.connections.length = 0; }, ...extra });
  const context = {
    currentTime: 0,
    decodeAudioData: async bytes => ({ decoded: bytes.name }),
    createGain: () => node({ gain: { value: 1, setTargetAtTime(value) { this.value = value; } } }),
    createBufferSource: () => {
      const source = node({ started: 0, stopped: 0, start() { this.started++; }, stop() { this.stopped++; } });
      sources.push(source);
      return source;
    },
  };
  return { ready: true, music: { name: 'music bus' }, synth: { context }, sources };
}

function fakeFetch(tracks = TRACKS, missing = []) {
  const asked = [];
  const fetch = async url => {
    asked.push(url);
    if (url.endsWith('tracks.json')) return { ok: true, json: async () => tracks };
    const name = url.split('/').pop();
    if (missing.includes(name)) return { ok: false, status: 404 };
    return { ok: true, arrayBuffer: async () => ({ name }) };
  };
  return { fetch, asked };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test('music waits for the browser to allow sound, then plays the menu track through the music bus', async () => {
  const output = fakeOutput();
  output.ready = false;
  const { fetch, asked } = fakeFetch();
  const music = new GameMusic(output, { tracksUrl: 'https://game.test/music/tracks.json', level: 'ch1', fetch });
  music.update(0.1, { state: 'lobby', locked: false });
  assert.equal(asked.length, 0, 'nothing loads before the first click');
  output.ready = true;
  music.update(0.1, { state: 'lobby', locked: false });
  await settle();
  music.update(0.1, { state: 'lobby', locked: false });
  await settle();
  music.update(1, { state: 'lobby', locked: false });
  assert.deepEqual(asked, ['https://game.test/music/tracks.json', 'https://game.test/music/menu.ogg']);
  const [source] = output.sources;
  assert.equal(source.loop, true, 'loops without a gap');
  assert.deepEqual(source.buffer, { decoded: 'menu.ogg' });
  assert.equal(source.started, 1);
  const [{ key, gain }] = music.mix;
  assert.equal(key, 'menu.ogg');
  assert.ok(gain > 0 && gain < 1, 'fading in');
  const gainNode = source.connections[0];
  assert.deepEqual(gainNode.connections, [output.music]);
  music.dispose();
  assert.equal(source.stopped, 1);
});

test('starting the game cross-fades from the menu track to the level track and drops the menu one', async () => {
  const output = fakeOutput();
  const { fetch } = fakeFetch();
  const music = new GameMusic(output, { tracksUrl: 'https://game.test/music/tracks.json', level: 'ch1', fetch });
  const step = async (dt, status) => { music.update(dt, status); await settle(); };
  await step(0, { state: 'lobby', locked: false });
  await step(0, { state: 'lobby', locked: false });
  await step(3, { state: 'lobby', locked: false });
  await step(0, { state: 'playing', locked: true });
  await step(1, { state: 'playing', locked: true });
  assert.deepEqual(music.mix.map(v => v.key), ['menu.ogg', 'forest.ogg']);
  await step(1.5, { state: 'playing', locked: true });
  assert.deepEqual(music.mix, [{ key: 'forest.ogg', gain: 1 }]);
  assert.equal(output.sources[0].stopped, 1, 'the menu source stopped');
  assert.deepEqual([...music.buffers.keys()], ['forest.ogg'], 'only the playing track stays decoded');
  await step(1, { state: 'playing', locked: false });
  assert.ok(music.mix[0].gain < 1, 'paused: turned down');
  music.dispose();
});

test('a missing music file or tracks.json stays quiet with a warning, not an error', async t => {
  const warnings = t.mock.method(console, 'warn', () => {});
  const output = fakeOutput();
  const { fetch } = fakeFetch(TRACKS, ['menu.ogg']);
  const music = new GameMusic(output, { tracksUrl: 'https://game.test/music/tracks.json', level: 'ch1', fetch });
  for (let i = 0; i < 3; i++) { music.update(1, { state: 'lobby', locked: false }); await settle(); }
  assert.equal(output.sources.length, 0);
  assert.equal(warnings.mock.callCount(), 1);
  const broken = new GameMusic(fakeOutput(), { tracksUrl: 'https://game.test/music/tracks.json', level: 'ch1',
    fetch: async () => ({ ok: false, status: 404 }) });
  broken.update(1, { state: 'lobby', locked: false });
  await settle();
  broken.update(1, { state: 'lobby', locked: false });
  assert.equal(warnings.mock.callCount(), 2);
  music.dispose();
  broken.dispose();
});
