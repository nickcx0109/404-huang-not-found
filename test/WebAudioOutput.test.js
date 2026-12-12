import test from 'node:test';
import assert from 'node:assert/strict';
import { SampleSound, SynthSound } from '../web/js/audio/Sound.js';
import { Synth } from '../web/js/audio/Synth.js';
import { WebAudioOutput } from '../web/js/audio/WebAudioOutput.js';
import { EFFECTS_TRIM } from '../web/js/audio/EffectsTrim.js';

test('disposing audio during a file read aborts loads without decoding against a closed context', async context => {
  let finishRead;
  let signal;
  let decodes = 0;
  let closes = 0;
  const warnings = context.mock.method(console, 'warn', () => {});
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    signal = options.signal;
    return { ok: true, arrayBuffer: () => new Promise(resolve => { finishRead = resolve; }) };
  });
  const output = new WebAudioOutput();
  output.synth = { context: { close: () => closes++, decodeAudioData: () => decodes++ } };
  output.library.set('old', {});
  const pending = output._decode(new URL('https://example.test/sound.wav'));
  await Promise.resolve();
  output.dispose();
  output.dispose();
  finishRead(new ArrayBuffer(0));
  assert.equal(await pending, null);
  assert.equal(signal.aborted, true);
  assert.equal(decodes, 0);
  assert.equal(closes, 1);
  assert.equal(output.library.size, 0);
  assert.equal(output.ready, false);
  assert.equal(warnings.mock.callCount(), 0);
  output.unlock();
  assert.equal(output.ready, false);
});

test('a decode that finishes after disposal cannot restore an old audio buffer', async context => {
  let finishDecode;
  context.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  const output = new WebAudioOutput();
  output.synth = { context: { close() {},
    decodeAudioData: () => new Promise(resolve => { finishDecode = resolve; }) } };
  const pending = output._decode(new URL('https://example.test/sound.wav'));
  await Promise.resolve();
  await Promise.resolve();
  output.dispose();
  finishDecode({ decoded: true });
  assert.equal(await pending, null);
});

test('closing the sound while a resume or suspend is still pending leaves no unhandled rejection', async () => {
  const unhandled = [];
  const onUnhandled = reason => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  try {
    // A real AudioContext rejects every pending resume() and suspend() with InvalidStateError when it is closed.
    const closed = () => Promise.reject(Object.assign(new Error('AudioContext is closed.'), { name: 'InvalidStateError' }));
    const context = { state: 'suspended', resume: closed, suspend: closed, close: closed };
    const output = new WebAudioOutput();
    output.synth = { context };
    output.unlock(); // resume()
    context.state = 'running';
    output.pause(); // suspend()
    context.state = 'suspended';
    output.resume(); // resume()
    output.dispose();
    await new Promise(resolve => setTimeout(resolve, 10));
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
  assert.deepEqual(unhandled, []);
});

function fakeContext(state = 'running') {
  const calls = [];
  return {
    calls,
    state,
    suspend() { calls.push('suspend'); this.state = 'suspended'; },
    resume() { calls.push('resume'); this.state = 'running'; },
    close() {},
  };
}

test('pause suspends the sound and resume lets it go on; a click while paused keeps it quiet', () => {
  const output = new WebAudioOutput();
  const context = fakeContext();
  output.synth = { context };
  output.pause();
  output.pause();
  assert.deepEqual(context.calls, ['suspend']);
  output.unlock(); // a key press or click while the game is paused
  assert.deepEqual(context.calls, ['suspend']);
  output.resume();
  output.resume();
  assert.deepEqual(context.calls, ['suspend', 'resume']);
  output.pause();
  output.dispose();
  output.resume();
  assert.deepEqual(context.calls, ['suspend', 'resume', 'suspend']);
});

test('sound unlocked while paused starts suspended', t => {
  const created = [];
  t.after(() => { delete globalThis.AudioContext; });
  globalThis.AudioContext = class {
    constructor() {
      this.state = 'running';
      this.destination = {};
      this.calls = [];
      created.push(this);
    }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    get sampleRate() { return 8; }
    createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    suspend() { this.calls.push('suspend'); this.state = 'suspended'; }
    resume() { this.calls.push('resume'); this.state = 'running'; }
    close() {}
  };
  const output = new WebAudioOutput({ manifestUrl: null });
  output.pause();
  output.unlock();
  assert.equal(output.ready, true);
  assert.deepEqual(created[0].calls, ['suspend']);
  output.resume();
  assert.deepEqual(created[0].calls, ['suspend', 'resume']);
  output.dispose();
});


test('loop mix moves without restarting its source and file replacement restarts once', () => {
  let starts = 0;
  let stops = 0;
  const nodes = [];
  const node = field => {
    const value = { [field]: { value: 0 }, connect() {}, disconnect() {} };
    nodes.push(value);
    return value;
  };
  const output = new WebAudioOutput();
  output.synth = { output: {}, context: { createGain: () => node('gain'),
    createStereoPanner: () => node('pan'), close() {} } };
  output.library.set('idle', { startLoop() { starts++; return () => stops++; } });
  output.setLoop('p2', 'idle', { pan: -1, gain: 0.5 });
  output.setLoop('p2', 'idle', { pan: 1, gain: 0.2 });
  assert.equal(starts, 1);
  assert.equal(stops, 0);
  assert.equal(nodes[0].gain.value, 0.2);
  assert.equal(nodes[1].pan.value, 1);
  output._restartLoopsOf('idle');
  assert.equal(starts, 2);
  assert.equal(stops, 1);
  output.dispose();
  assert.equal(stops, 2);
});


function setup() {
  const nodes = [];
  const calls = [];
  const node = () => {
    const result = {
      connections: [],
      connect(destination) { this.connections.push(destination); },
      disconnect() { this.connections.length = 0; },
    };
    nodes.push(result);
    return result;
  };
  const context = {
    currentTime: 1,
    createGain: () => Object.assign(node(), {
      gain: { setTargetAtTime: (...args) => calls.push(['fade', ...args]) },
    }),
    createStereoPanner: () => Object.assign(node(), { pan: {} }),
    createBufferSource: () => Object.assign(node(), {
      start() {},
      stop: when => calls.push(['stop', when]),
    }),
    close: () => calls.push(['close']),
  };
  const output = new WebAudioOutput();
  output.synth = Object.assign(Object.create(Synth.prototype), { context, output: {} });
  return { output, nodes, calls };
}

test('a stopped loop stays connected through the fade and disconnects on ended', () => {
  const { output, nodes, calls } = setup();
  output.library.set('idle', new SampleSound([{}]));
  output.setLoop('saw', 'idle');
  const [, , source] = nodes;
  output.setLoop('saw', null);
  output.setLoop('saw', null);
  assert.deepEqual(calls, [['fade', 0, 1, 0.03], ['stop', 1.15]]);
  assert.equal(nodes.every(node => node.connections.length === 1), true);
  source.onended();
  assert.equal(nodes.every(node => node.connections.length === 0), true);
  assert.equal(output.loopDisconnects.size, 0);
});

test('an unavailable loop keeps its latest mix without leaving connected nodes', () => {
  const { output, nodes } = setup();
  output.setLoop('saw', 'idle');
  assert.equal(nodes.length, 0);
  output.library.set('idle', new SynthSound(() => {}));
  output.setLoop('saw', 'idle', { gain: 0.4, pan: -0.7 });
  assert.equal(nodes.every(node => node.connections.length === 0), true);
  output.library.set('idle', new SampleSound([{}]));
  output._restartLoopsOf('idle');
  const [gain, panner, source] = nodes.slice(2);
  assert.equal(gain.gain.value, 0.4);
  assert.equal(panner.pan.value, -0.7);
  output.setLoop('saw', null);
  output.dispose();
  assert.equal(gain.connections.length, 0);
  assert.equal(panner.connections.length, 0);
  assert.equal(output.loopDisconnects.size, 0);
  source.onended();
  assert.equal(nodes.every(node => node.connections.length === 0), true);
});

function fakeAudioContextClass(created, { compressor = true } = {}) {
  const node = extra => ({ connections: [], connect(target) { this.connections.push(target); }, disconnect() {}, ...extra });
  const param = value => ({ value });
  return class {
    constructor() {
      this.state = 'running';
      this.destination = { name: 'destination' };
      created.push(this);
      if (compressor) {
        this.createDynamicsCompressor = () => (this.limiter = node({ threshold: param(-24), knee: param(30),
          ratio: param(12), attack: param(0.003), release: param(0.25), reduction: 0 }));
      }
    }
    createGain() { return node({ gain: param(1) }); }
    get sampleRate() { return 8; }
    createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    suspend() {}
    resume() {}
    close() {}
  };
}

function fakeSettings(values) {
  return { get: key => values[key], onChange: () => () => {} };
}

test('master runs through a limiter to the speakers', t => {
  const created = [];
  t.after(() => { delete globalThis.AudioContext; });
  globalThis.AudioContext = fakeAudioContextClass(created);
  const output = new WebAudioOutput({ manifestUrl: null });
  output.unlock();
  const [context] = created;
  assert.equal(output.limiter, context.limiter);
  assert.deepEqual(output.master.connections, [output.limiter]);
  assert.deepEqual(output.limiter.connections, [context.destination]);
  assert.ok(output.limiter.threshold.value < 0 && output.limiter.ratio.value >= 20);
  output.dispose();
});

test('without a compressor the master still reaches the speakers', t => {
  const created = [];
  t.after(() => { delete globalThis.AudioContext; });
  globalThis.AudioContext = fakeAudioContextClass(created, { compressor: false });
  const output = new WebAudioOutput({ manifestUrl: null });
  output.unlock();
  assert.equal(output.limiter, null);
  assert.deepEqual(output.master.connections, [created[0].destination]);
  output.dispose();
});

test('sliders set the gains through the volume curve, full master is gain 1', t => {
  const created = [];
  t.after(() => { delete globalThis.AudioContext; });
  globalThis.AudioContext = fakeAudioContextClass(created);
  const full = new WebAudioOutput({ manifestUrl: null, settings: fakeSettings({ masterVolume: 1, effectsVolume: 1, musicVolume: 1 }) });
  full.unlock();
  assert.equal(full.master.gain.value, 1);
  full.dispose();
  const half = new WebAudioOutput({ manifestUrl: null, settings: fakeSettings({ masterVolume: 0.5, effectsVolume: 0.5, musicVolume: 0.8 }) });
  half.unlock();
  assert.equal(half.master.gain.value, 0.25);
  assert.ok(Math.abs(half.synth.output.gain.value - 0.25 * EFFECTS_TRIM) < 1e-9);
  assert.ok(Math.abs(half.priority.gain.value - 0.25 * EFFECTS_TRIM) < 1e-9);
  assert.ok(Math.abs(half.music.gain.value - 0.64) < 1e-9);
  half.dispose();
});
