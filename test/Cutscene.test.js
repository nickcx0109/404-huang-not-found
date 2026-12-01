import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Typewriter } from '../web/js/cutscenes/logic/Typewriter.js';
import { SplitLine } from '../web/js/cutscenes/logic/SplitLine.js';
import { CameraMove } from '../web/js/cutscenes/logic/CameraMove.js';
import { CutsceneTimeline, CAPTION_TAIL_SECONDS } from '../web/js/cutscenes/logic/CutsceneTimeline.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('Typewriter types one line at a time, clears between lines and keeps the last one', () => {
  const tw = new Typewriter(['AB', 'C D'], { charSeconds: 0.1, holdSeconds: 1, gapSeconds: 0.5, delaySeconds: 0.2 });

  assert.deepEqual(tw.at(0.1), { index: -1, text: '', typing: false, fresh: 0, clearsIn: Infinity, done: false });
  assert.equal(tw.at(0.2).text, 'A');
  assert.equal(tw.at(0.2).typing, true);
  assert.equal(tw.at(0.35).text, 'AB');
  assert.equal(tw.at(0.35).typing, false);
  // line 0: 0.2 .. 0.4 typed, held until 1.4; gap until 1.9
  assert.equal(tw.at(1.39).text, 'AB');
  near(tw.at(1.3).clearsIn, 0.1);
  assert.equal(tw.at(1.6).index, -1);
  assert.equal(tw.at(1.9).text, 'C');
  near(tw.at(2.0).fresh, 0.1);
  assert.equal(tw.at(2.15).text, 'C D');
  // line 1 typed at 2.2, held until 3.2, then stays on screen
  near(tw.duration, 3.2);
  assert.equal(tw.at(3.1).done, false);
  assert.equal(tw.at(3.1).clearsIn, Infinity);
  assert.deepEqual(
    { text: tw.at(99).text, done: tw.at(99).done, index: tw.at(99).index },
    { text: 'C D', done: true, index: 1 },
  );
});

test('Typewriter counts keystrokes without spaces and lets a line be slower', () => {
  const tw = new Typewriter(['A B', { text: 'GO', charSeconds: 0.5, holdSeconds: 2 }], { charSeconds: 0.1, holdSeconds: 0, gapSeconds: 0 });
  assert.equal(tw.keystrokes(-1), 0);
  assert.equal(tw.keystrokes(0.15), 1);   // "A " -> one key
  assert.equal(tw.keystrokes(0.25), 2);   // "A B"
  // line 1 starts at 0.3, 0.5 s per character
  assert.equal(tw.keystrokes(0.31), 3);
  assert.equal(tw.keystrokes(0.79), 3);
  assert.equal(tw.keystrokes(0.81), 4);
  assert.equal(tw.keystrokes(50), 4);
  near(tw.duration, 0.3 + 1 + 2);

  let last = 0;
  for (let t = 0; t < 4; t += 0.01) {
    const now = tw.keystrokes(t);
    assert.ok(now >= last, 'never goes down');
    last = now;
  }
});

test('Typewriter cursor is solid while typing and blinks after', () => {
  const tw = new Typewriter(['ABCDEFGHIJ'], { charSeconds: 0.1, holdSeconds: 5 });
  assert.equal(tw.cursorOn(0.55), true);
  assert.equal(tw.cursorOn(2.2, 0.5), true);
  assert.equal(tw.cursorOn(2.7, 0.5), false);
  assert.equal(new Typewriter(['X'], { delaySeconds: 1 }).cursorOn(0.5), false);
});

test('Typewriter rejects bad input', () => {
  assert.throws(() => new Typewriter([]), RangeError);
  assert.throws(() => new Typewriter(['']), RangeError);
  assert.throws(() => new Typewriter(['A'], { charSeconds: 0 }), RangeError);
  assert.throws(() => new Typewriter(['A'], { gapSeconds: -1 }), RangeError);
  assert.throws(() => new Typewriter([{ text: 'A', charSeconds: -1 }]), RangeError);
  assert.equal(Typewriter.fromSpec({ lines: ['AB'], charSeconds: 1, holdSeconds: 0 }).duration, 2);
});

test('SplitLine gives matching clip paths for the two panels', () => {
  const line = new SplitLine({ top: 0.57, bottom: 0.37 });
  near(line.xAt(0), 0.57);
  near(line.xAt(1), 0.37);
  near(line.xAt(0.5), 0.47);
  near(line.leftCentre, 0.235);
  near(line.rightCentre, 0.735);
  assert.equal(line.clipPath('left'), 'polygon(0% 0%, 57% 0%, 37% 100%, 0% 100%)');
  assert.equal(line.clipPath('right'), 'polygon(57% 0%, 100% 0%, 100% 100%, 37% 100%)');
  assert.throws(() => line.clipPath('up'), RangeError);
  assert.throws(() => new SplitLine({ top: 1.2 }), RangeError);
  assert.throws(() => new SplitLine({ bottom: 0 }), RangeError);
});

test('CameraMove eases from one framing to the other', () => {
  const move = new CameraMove({ from: { x: -10, scale: 1 }, to: { x: 10, scale: 1.2 } });
  assert.deepEqual(move.at(0), { x: -10, y: 0, scale: 1 });
  assert.deepEqual(move.at(1), { x: 10, y: 0, scale: 1.2 });
  assert.deepEqual(move.at(2), move.at(1));
  near(move.at(0.5).x, 0);
  assert.ok(move.at(0.1).x - move.at(0).x < move.at(0.55).x - move.at(0.45).x, 'starts slow');
  assert.equal(move.transform(0), 'translate(-10%, 0%) scale(1)');

  const still = new CameraMove({ from: { x: 5, scale: 1.1 } });
  assert.deepEqual(still.at(0.7), { x: 5, y: 0, scale: 1.1 });
  assert.throws(() => new CameraMove({ from: { scale: 0 } }), RangeError);
  assert.throws(() => new CameraMove({ to: { x: 'a' } }), RangeError);
});

test('CutsceneTimeline lays shots end to end and sizes captioned shots by their captions', () => {
  const timeline = new CutsceneTimeline({
    next: 'index.html',
    shots: [
      { id: 'a', type: 'image', duration: 2 },
      { id: 'b', type: 'split', captions: { lines: ['AB'], charSeconds: 0.5, holdSeconds: 1 } },
      { id: 'c', type: 'image', duration: 1 },
    ],
  });
  near(timeline.entries[1].duration, 2 + CAPTION_TAIL_SECONDS);
  near(timeline.duration, 2 + 2 + CAPTION_TAIL_SECONDS + 1);
  assert.equal(timeline.next, 'index.html');
  assert.equal(timeline.at(-1).entry.id, 'a');
  assert.equal(timeline.at(1.99).entry.id, 'a');
  const mid = timeline.at(2.5);
  assert.equal(mid.entry.id, 'b');
  near(mid.local, 0.5);
  assert.equal(timeline.at(timeline.duration - 0.01).entry.id, 'c');
  assert.equal(timeline.at(timeline.duration), null);
  assert.equal(timeline.startOf('c'), 4 + CAPTION_TAIL_SECONDS);
  assert.throws(() => timeline.startOf('zz'), RangeError);
});

test('CutsceneTimeline rejects broken scripts', () => {
  assert.throws(() => new CutsceneTimeline({}), RangeError);
  assert.throws(() => new CutsceneTimeline({ shots: [] }), RangeError);
  assert.throws(() => new CutsceneTimeline({ shots: [{ id: 'a', duration: 1 }] }), RangeError);
  assert.throws(() => new CutsceneTimeline({ shots: [{ id: 'a', type: 'image' }] }), RangeError);
  assert.throws(() => new CutsceneTimeline({ shots: [{ id: 'a', type: 'image', duration: 1 }, { id: 'a', type: 'image', duration: 1 }] }), RangeError);
});

test('the opening cutscene file is a valid script whose pictures exist', async () => {
  const base = new URL('../web/assets/cutscenes/', import.meta.url);
  const script = JSON.parse(await readFile(new URL('opening.json', base), 'utf8'));
  const timeline = new CutsceneTimeline(script);
  assert.ok(timeline.duration > 40 && timeline.duration < 90);

  const images = new Set();
  for (const { spec } of timeline.entries) {
    if (spec.image) images.add(spec.image);
    for (const side of ['left', 'right']) if (spec[side]?.image) images.add(spec[side].image);
  }
  assert.ok(images.size > 0);
  for (const image of images) {
    await readFile(new URL(image, base)); // throws if missing
  }
  assert.deepEqual(timeline.entries.map(e => e.id), [
    'c1_01', 'c1_02', 'c1_03', 'c1_04', 'c1_05', 'c1_06', 'c1_07', 'c1_08', 'c1_09', 'c1_10', 'title',
  ]);
  const call = timeline.entries.find(e => e.id === 'c1_08');
  assert.equal(call.captions.lines.length, 3, 'the phone call types three lines');
  assert.equal(timeline.entries.at(-1).spec.type, 'title');
});

test('ShotTypes creates the registered class for each type and refuses unknown or duplicate types', async () => {
  const { ShotTypes } = await import('../web/js/cutscenes/ShotTypes.js');
  const { Shot } = await import('../web/js/cutscenes/Shot.js');
  class Still extends Shot {}
  class Wipe extends Shot {}
  const types = new ShotTypes().register('still', Still).register('wipe', Wipe);
  const options = { assetUrl: f => `/x/${f}` };

  const shot = types.create({ type: 'wipe', id: 'w' }, options);
  assert.ok(shot instanceof Wipe);
  assert.equal(shot.spec.id, 'w');
  assert.equal(shot.assetUrl('a.webp'), '/x/a.webp');
  assert.deepEqual(shot.pictures, []);
  assert.throws(() => shot.build(), /Wipe must implement build/);
  assert.equal(types.has('still'), true);
  assert.equal(types.has('video'), false);
  assert.throws(() => types.create({ type: 'video' }, options), /Unknown shot type "video"/);
  assert.throws(() => types.register('still', Still), /already registered/);
});

test('every shot of the opening keeps the picture covering the frame while it moves', async () => {
  const base = new URL('../web/assets/cutscenes/', import.meta.url);
  const timeline = new CutsceneTimeline(JSON.parse(await readFile(new URL('opening.json', base), 'utf8')));
  const { ShotTypes } = await import('../web/js/cutscenes/ShotTypes.js');
  const { ImageShot } = await import('../web/js/cutscenes/ImageShot.js');
  const { SplitShot } = await import('../web/js/cutscenes/SplitShot.js');
  const { TitleShot } = await import('../web/js/cutscenes/TitleShot.js');
  const known = new ShotTypes().register('image', ImageShot).register('split', SplitShot).register('title', TitleShot);

  for (const { id, spec } of timeline.entries) {
    assert.ok(known.has(spec.type), `${id} uses a registered shot type`);
    for (const move of [spec.move, spec.left?.move, spec.right?.move].filter(Boolean)) {
      const camera = new CameraMove(move);
      for (let p = 0; p <= 1; p += 0.05) {
        const { x, y, scale } = camera.at(p);
        const room = (scale - 1) * 50; // how far the picture may shift before an edge shows
        assert.ok(Math.abs(x) <= room + 1e-9 && Math.abs(y) <= room + 1e-9, `${id} shows an edge at progress ${p.toFixed(2)}`);
      }
    }
  }
});

test('image and split shots list the pictures they need', async () => {
  const { ImageShot } = await import('../web/js/cutscenes/ImageShot.js');
  const { SplitShot } = await import('../web/js/cutscenes/SplitShot.js');
  const { TitleShot } = await import('../web/js/cutscenes/TitleShot.js');
  const options = { assetUrl: f => `/c/${f}` };
  assert.deepEqual(new ImageShot({ image: 'a.webp' }, options).pictures, ['/c/a.webp']);
  assert.deepEqual(
    new SplitShot({ line: { top: 0.5, bottom: 0.4 }, left: { image: 'l.webp' }, right: { image: 'r.webp' } }, options).pictures,
    ['/c/l.webp', '/c/r.webp'],
  );
  assert.deepEqual(new TitleShot({ type: 'title' }, options).pictures, []);
  assert.throws(() => new ImageShot({}, options), RangeError);
  assert.throws(() => new SplitShot({ left: { image: 'l.webp' } }, options), RangeError);
});

test('cutscene.css only uses cs- prefixed classes, and the centred glitch comes after the plain one', async () => {
  const css = (await readFile(new URL('../web/css/cutscene.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const classes = [...css.matchAll(/(?<![\w\d])\.([A-Za-z][\w-]*)/g)].map(m => m[1]);
  assert.ok(classes.length > 10);
  assert.deepEqual(classes.filter(name => !name.startsWith('cs-')), [], 'unprefixed classes would leak into the game page');
  assert.ok(!/#(stage|skip|start|error)\b/.test(css), 'no bare ids either');
  const plain = css.indexOf('.cs-caption.cs-glitch {');
  const centred = css.indexOf('.cs-caption.cs-caption--center.cs-glitch {');
  assert.ok(plain >= 0 && centred > plain, 'the centred glitch rule must win over the plain one');
});

test('KeyClick makes no sound until the audio context is running, and never queues ticks', async () => {
  const { KeyClick } = await import('../web/js/cutscenes/KeyClick.js');
  const made = [];
  class FakeContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
      this.resumed = 0;
      this.closed = false;
      made.push(this);
    }
    resume() { this.resumed += 1; this.state = 'running'; return Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: n => n, disconnect() {} };
    }
    createOscillator() {
      const osc = { frequency: { setValueAtTime() {} }, started: 0, connect: n => n, disconnect() {}, start() { osc.started += 1; }, stop() {} };
      this.oscillators.push(osc);
      return osc;
    }
    oscillators = [];
  }

  const click = new KeyClick({ audioContext: FakeContext });
  click.play(); // before unlock: nothing, and no context made
  assert.equal(made.length, 0);

  click.unlock();
  assert.equal(made.length, 1);
  assert.equal(made[0].resumed, 1, 'unlock resumes a suspended context');
  click.unlock();
  assert.equal(made.length, 1, 'unlock twice keeps the one context');

  click.play();
  assert.equal(made[0].oscillators.length, 1);
  assert.equal(made[0].oscillators[0].started, 1);

  made[0].state = 'suspended'; // e.g. the tab lost focus
  click.play();
  assert.equal(made[0].oscillators.length, 1, 'no tick is queued while suspended');

  assert.equal(new KeyClick({ audioContext: FakeContext, volume: 0 }).volume, 0);
  const quiet = new KeyClick({ audioContext: FakeContext, volume: 0 });
  quiet.unlock();
  quiet.play();
  assert.equal(made[1].oscillators.length, 0, 'volume 0 makes no oscillator');

  assert.equal(new KeyClick({ audioContext: null }).unlock(), undefined, 'no WebAudio: stays silent');
  click.close();
  assert.equal(made[0].closed, true);
  assert.equal(click.ctx, null);
});

test('loadCutscene returns null for a cutscene that does not exist, and the timeline for one that does', async () => {
  const { loadCutscene } = await import('../web/js/cutscenes/CutsceneLoader.js');
  const base = new URL('http://x.test/assets/cutscenes/');
  const script = { shots: [{ id: 'a', type: 'image', duration: 1 }], next: 'index.html' };
  const fetchFn = async url => (String(url) === 'http://x.test/assets/cutscenes/found.json'
    ? { ok: true, json: async () => script }
    : { ok: false, status: 404 });

  const found = await loadCutscene('found', { fetchFn, base });
  assert.equal(found.id, 'found');
  assert.equal(found.timeline.next, 'index.html');
  assert.equal(String(found.scriptUrl), 'http://x.test/assets/cutscenes/found.json');
  assert.equal(await loadCutscene('nope', { fetchFn, base }), null);
  assert.equal(await loadCutscene('../secret', { fetchFn, base }), null);
  assert.equal(await loadCutscene(undefined, { fetchFn, base }), null);
  assert.equal(await loadCutscene('found', { fetchFn: async () => { throw new Error('offline'); }, base }), null);
  await assert.rejects(loadCutscene('found', { fetchFn: async () => ({ ok: true, json: async () => ({}) }), base }), RangeError);
});

test('playCutscene resolves "missing" without touching the page when the cutscene does not exist', async () => {
  const { playCutscene } = await import('../web/js/cutscenes/playCutscene.js');
  assert.equal(await playCutscene('nope', { loader: async () => null }), 'missing');
  // the busy flag was released, so the next call is answered normally too
  assert.equal(await playCutscene('nope-again', { loader: async () => null }), 'missing');
});
