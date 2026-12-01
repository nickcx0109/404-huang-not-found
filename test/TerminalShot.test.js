import test from 'node:test';
import assert from 'node:assert/strict';
import { TerminalScript, TERMINAL_LEVELS } from '../web/js/cutscenes/logic/TerminalScript.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { Shot } from '../web/js/cutscenes/Shot.js';
import { TerminalShot } from '../web/js/cutscenes/TerminalShot.js';
import { installFakeDom } from './support/FakeDom.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const assetUrl = file => file;

const script = () => new TerminalScript({
  lines: ['AB', { text: 'CDE', level: 'error', charSeconds: 0.5 }, { text: 'F', color: '#ff0', pauseBefore: 1 }],
  charSeconds: 0.1, lineGapSeconds: 0.2, startDelay: 1, holdSeconds: 2,
});

test('terminal lines are typed one after another with a pause between them', () => {
  const term = script();
  // line 0 starts at 1.0 and is typed at 1.2; line 1 starts at 1.4 (0.5 s per character) and is typed at 2.9;
  // line 2 starts after 0.2 gap + 1 pause = 4.1 and is typed at 4.2
  assert.deepEqual(term.lines.map(l => [l.start, l.typedAt].map(x => Math.round(x * 1e6) / 1e6)), [[1, 1.2], [1.4, 2.9], [4.1, 4.2]]);
  near(term.duration, 4.2 + 2);
  assert.deepEqual(term.at(0.5), { lines: [], active: -1, typing: false, errorAge: Infinity });
  assert.equal(term.at(1).lines[0].text, 'A');
  assert.equal(term.at(1.15).lines[0].text, 'AB');
  assert.equal(term.at(1.15).lines[0].done, true);
  const mid = term.at(1.95);
  assert.deepEqual(mid.lines.map(l => l.text), ['AB', 'CD']);
  assert.equal(mid.active, 1);
  assert.equal(mid.typing, true);
  assert.equal(term.at(3.5).typing, false, 'between lines the cursor idles');
  assert.equal(term.at(99).lines.length, 3);
  assert.equal(term.at(99).lines[2].color, '#ff0');
});

test('an error line reports how long ago it appeared, for the glitch', () => {
  const term = script();
  assert.equal(term.at(1.3).errorAge, Infinity);
  near(term.at(1.6).errorAge, 0.2);
  near(term.at(3).errorAge, 1.6);
});

test('the terminal cursor is solid while typing and blinks while idle', () => {
  const term = script();
  assert.equal(term.cursorOn(1.95), true);
  assert.equal(term.cursorOn(3.0, 0.5), true); // floor(6) even
  assert.equal(term.cursorOn(3.6, 0.5), false);
});

test('terminal keystrokes count non-space characters and never go down', () => {
  const term = new TerminalScript({ lines: ['A B', 'CD'], charSeconds: 0.1, lineGapSeconds: 0, startDelay: 0 });
  assert.equal(term.keystrokes(-1), 0);
  assert.equal(term.keystrokes(0.15), 1);
  assert.equal(term.keystrokes(0.25), 2);
  assert.equal(term.keystrokes(0.35), 3);
  assert.equal(term.keystrokes(99), 4);
  let last = 0;
  for (let t = 0; t < 1; t += 0.01) {
    const now = term.keystrokes(t);
    assert.ok(now >= last);
    last = now;
  }
});

test('terminal JSON is validated', () => {
  assert.throws(() => new TerminalScript({}), RangeError);
  assert.throws(() => new TerminalScript({ lines: [] }), RangeError);
  assert.throws(() => new TerminalScript({ lines: [''] }), RangeError);
  assert.throws(() => new TerminalScript({ lines: [{ level: 'error' }] }), RangeError);
  assert.throws(() => new TerminalScript({ lines: [{ text: 'A', level: 'fatal' }] }), /unknown level/);
  assert.throws(() => new TerminalScript({ lines: [{ text: 'A', color: 'url(x)' }] }), /colour/);
  assert.throws(() => new TerminalScript({ lines: [{ text: 'A', color: 'red' }] }), /colour/);
  assert.throws(() => new TerminalScript({ lines: ['A'], charSeconds: 0 }), RangeError);
  assert.throws(() => new TerminalScript({ lines: ['A'], holdSeconds: -1 }), RangeError);
  assert.throws(() => new TerminalScript({ lines: [{ text: 'A', pauseBefore: -1 }] }), RangeError);
  for (const level of TERMINAL_LEVELS) assert.doesNotThrow(() => new TerminalScript({ lines: [{ text: 'A', level }] }));
  assert.doesNotThrow(() => new TerminalScript({ lines: [{ text: 'A', color: '#12AB9f' }] }));
});

test('the registry builds a TerminalShot and checks its flags', () => {
  const types = createShotTypes();
  const shot = types.create({ type: 'terminal', lines: ['A'], scanlines: true, glitch: true }, { assetUrl });
  assert.ok(shot instanceof Shot && shot instanceof TerminalShot);
  assert.deepEqual(shot.pictures, []);
  assert.throws(() => types.create({ type: 'terminal', lines: ['A'], glitch: 'yes' }, { assetUrl }), RangeError);
  assert.throws(() => types.create({ type: 'terminal' }, { assetUrl }), RangeError);
});

test('a terminal shot lasts until its last line is typed, unless the script or a voice decides', () => {
  const types = createShotTypes();
  const durationFor = (spec, fallback) => types.durationFor(spec, fallback);
  const timeline = new CutsceneTimeline({ shots: [
    { id: 'own', type: 'terminal', lines: ['ABCD'], charSeconds: 0.1, startDelay: 0, holdSeconds: 1 },
    { id: 'fixed', type: 'terminal', lines: ['ABCD'], duration: 9 },
  ] }, durationFor);
  near(timeline.entries[0].duration, 1.4);
  assert.equal(timeline.entries[1].duration, 9);
  const shot = types.create(timeline.entries[0].spec, { assetUrl });
  assert.equal(shot.resolveDuration(undefined), shot.script.duration, 'a voice is never longer-cut than the typing');
  assert.equal(shot.audio.resolveDuration(1.4, () => shot.resolveDuration(undefined)), 1.4);
});

test('a terminal draws its typed lines with level classes, a cursor on the newest line and the error glitch', t => {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  const shot = createShotTypes().create({
    type: 'terminal', glitch: true, scanlines: true, charSeconds: 0.1, lineGapSeconds: 0.2, startDelay: 0,
    lines: ['OK LINE', { text: 'FATAL', level: 'error' }, { text: 'tint', color: '#abc' }],
  }, { assetUrl });
  const root = shot.build();
  const rows = root.findAll('cs-term-line');
  assert.equal(rows.length, 3);
  assert.ok(rows[1].classes.has('cs-term-error'));
  assert.equal(rows[2].style.color, '#abc');
  assert.equal(root.findAll('cs-term-sweep').length, 1);

  shot.update(0, { time: 0.35 });
  assert.equal(rows[0].allText.replace('█', ''), 'OK L');
  assert.equal(rows[0].children.at(-1).classes.has('cs-term-cursor'), true, 'the cursor follows the text');
  assert.equal(root.classes.has('cs-term-glitch'), false);
  shot.update(0, { time: 1.15 }); // line 0 typed by 0.7, line 1 starts at 0.9
  assert.equal(rows[1].allText.replace('█', ''), 'FAT');
  assert.equal(rows[0].allText.includes('█'), false, 'the cursor moved on');
  assert.equal(root.classes.has('cs-term-glitch'), true);
  shot.update(0, { time: 3 });
  assert.equal(root.classes.has('cs-term-glitch'), false);
  shot.update(0); // the first frame at mount has no timing: it draws time 0
  assert.equal(rows[0].allText.replace('█', ''), 'O');
  assert.equal(rows[1].allText, '');
  shot.unmount();
});
