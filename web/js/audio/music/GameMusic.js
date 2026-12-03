import { MusicPlaylist } from './logic/MusicPlaylist.js';
import { MusicDirector } from './logic/MusicDirector.js';
import { MusicMixer } from './logic/MusicMixer.js';

/** How quickly a gain node follows the mixer between two updates (WebAudio time constant, seconds). */
const GLIDE = 0.04;

/**
 * Background music while playing (`play=1`). Every track goes through the `music` bus of a
 * WebAudioOutput, so the music and master sliders apply and the limiter sees it. A track is decoded
 * into an AudioBuffer and played with `loop = true`, which repeats without a gap (an `<audio loop>`
 * leaves one).
 *
 * Nothing loads before the browser allows sound (the output is unlocked by the first click or key).
 * Then `update(dt, status)` asks MusicDirector what should play, MusicMixer how loud every track is
 * at this moment, and moves the gain nodes there. Only the tracks the mixer holds stay decoded.
 * The caller drives `update` from a timer that keeps running on menus and while paused.
 */
export class GameMusic {
  /**
   * @param {import('../WebAudioOutput.js').WebAudioOutput} output
   * @param {{tracksUrl: string, level: string, menuInLobby?: boolean, fetch?: typeof fetch}} options
   */
  constructor(output, { tracksUrl, level, menuInLobby = true, fetch = (...args) => globalThis.fetch(...args) }) {
    this.output = output;
    this.tracksUrl = tracksUrl;
    this.level = level;
    this.menuInLobby = menuInLobby;
    this.fetch = fetch;
    this.director = null;
    this.mixer = null;
    this.loading = null;
    /** @type {Map<string, {buffer: AudioBuffer|null, failed: boolean}>} */
    this.buffers = new Map();
    /** @type {Map<string, {source: AudioBufferSourceNode, gain: GainNode}>} */
    this.voices = new Map();
    this.loads = new AbortController();
    this.disposed = false;
  }

  /** What is sounding: `[{ key, gain }]` from the last update (for tools and tests). */
  get mix() {
    return [...this.voices].map(([key, voice]) => ({ key, gain: voice.gain.gain.value }));
  }

  /** @param {number} dt  @param {{state: string|null, locked: boolean, down?: boolean}} status */
  update(dt, status) {
    if (this.disposed || !this.output.ready) return;
    if (!this.director) {
      this.loading ??= this.#loadPlaylist();
      return;
    }
    const { track, level } = this.director.decide(status);
    const target = track ? { key: track.src, level } : null;
    if (target) this.#want(target.key);
    const mix = this.mixer.update(dt, target, key => Boolean(this.buffers.get(key)?.buffer));
    const sounding = new Set();
    for (const { key, gain } of mix) {
      const voice = this.voices.get(key) ?? this.#start(key);
      if (!voice) continue;
      sounding.add(key);
      voice.gain.gain.setTargetAtTime(gain, this.output.synth.context.currentTime, GLIDE);
    }
    for (const key of [...this.voices.keys()]) if (!sounding.has(key)) this.#stop(key);
    const wanted = new Set(mix.map(voice => voice.key));
    if (target) wanted.add(target.key);
    for (const key of [...this.buffers.keys()]) if (!wanted.has(key)) this.buffers.delete(key);
  }

  async #loadPlaylist() {
    try {
      const response = await this.fetch(this.tracksUrl, { signal: this.loads.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + this.tracksUrl);
      const playlist = MusicPlaylist.parse(await response.json());
      if (this.disposed) return;
      this.director = new MusicDirector(playlist, { level: this.level, menuInLobby: this.menuInLobby });
      this.mixer = new MusicMixer({ fadeSeconds: playlist.fadeSeconds });
    } catch (error) {
      if (!this.disposed) console.warn('[music] no game music:', error);
    }
  }

  #want(key) {
    if (this.buffers.has(key)) return;
    const entry = { buffer: null, failed: false };
    this.buffers.set(key, entry);
    this.#decode(key).then(buffer => {
      entry.buffer = buffer;
      entry.failed = !buffer;
    });
  }

  async #decode(key) {
    const url = new URL(key, new URL(this.tracksUrl, globalThis.location?.href));
    try {
      const response = await this.fetch(url.href, { signal: this.loads.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = await response.arrayBuffer();
      if (this.disposed) return null;
      const buffer = await this.output.synth.context.decodeAudioData(bytes);
      return this.disposed ? null : buffer;
    } catch (error) {
      if (!this.disposed) console.warn('[music] could not load', url.href, error);
      return null;
    }
  }

  #start(key) {
    const buffer = this.buffers.get(key)?.buffer;
    if (!buffer) return null;
    const context = this.output.synth.context;
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(this.output.music);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    const voice = { source, gain };
    this.voices.set(key, voice);
    return voice;
  }

  #stop(key) {
    const voice = this.voices.get(key);
    this.voices.delete(key);
    voice.source.stop();
    voice.source.disconnect();
    voice.gain.disconnect();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.loads.abort();
    for (const key of [...this.voices.keys()]) this.#stop(key);
    this.buffers.clear();
  }
}
