import test from 'node:test';
import assert from 'node:assert/strict';
import { ClipboardWriter } from '../web/js/ui/hud/logic/ClipboardWriter.js';

test('the clipboard API is used first and the text is passed through', async () => {
  const written = [];
  let legacyCalls = 0;
  const writer = new ClipboardWriter({
    clipboard: () => ({ writeText: async text => { written.push(text); } }),
    legacy: () => { legacyCalls++; return true; },
  });
  assert.equal(await writer.write('http://x'), 'copied');
  assert.deepEqual(written, ['http://x']);
  assert.equal(legacyCalls, 0);
});

test('a refused clipboard falls back to the legacy copy', async () => {
  const seen = [];
  const writer = new ClipboardWriter({
    clipboard: () => ({ writeText: async () => { throw new Error('refused'); } }),
    legacy: text => { seen.push(text); return true; },
  });
  assert.equal(await writer.write('abc'), 'copied');
  assert.deepEqual(seen, ['abc']);
});

test('no clipboard and a failing or throwing legacy copy is failed', async () => {
  assert.equal(await new ClipboardWriter({ clipboard: () => null, legacy: () => false }).write('a'), 'failed');
  assert.equal(await new ClipboardWriter({ legacy: () => { throw new Error('x'); } }).write('a'), 'failed');
  assert.equal(await new ClipboardWriter().write('a'), 'failed');
});

test('empty or non-string text is failed without calling anything', async () => {
  let calls = 0;
  const writer = new ClipboardWriter({ clipboard: () => { calls++; return null; }, legacy: () => { calls++; return true; } });
  assert.equal(await writer.write(''), 'failed');
  assert.equal(await writer.write(null), 'failed');
  assert.equal(calls, 0);
});

function fakeDoc({ execCommand = cmd => cmd === 'copy', body = { appendChild() {} } } = {}) {
  const area = {
    value: '', style: {}, selected: false, removed: false,
    setAttribute() {}, select() { area.selected = true; }, remove() { area.removed = true; },
  };
  const doc = { body, createElement: () => area };
  if (execCommand) doc.execCommand = execCommand;
  return { doc, area };
}

test('legacyCopy fills, selects, copies and removes a hidden textarea', () => {
  const { doc, area } = fakeDoc();
  assert.equal(ClipboardWriter.legacyCopy(doc, 'link'), true);
  assert.equal(area.value, 'link');
  assert.equal(area.selected, true);
  assert.equal(area.removed, true);
});

test('legacyCopy is false without execCommand or body', () => {
  assert.equal(ClipboardWriter.legacyCopy(fakeDoc({ execCommand: null }).doc, 't'), false);
  assert.equal(ClipboardWriter.legacyCopy(fakeDoc({ body: null }).doc, 't'), false);
});

test('legacyCopy is false when execCommand throws, and still removes the textarea', () => {
  const { doc, area } = fakeDoc({ execCommand: () => { throw new Error('no'); } });
  assert.equal(ClipboardWriter.legacyCopy(doc, 't'), false);
  assert.equal(area.removed, true);
});

test('forPage builds without a navigator and reads it only when writing', async () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: undefined });
    const writer = ClipboardWriter.forPage(fakeDoc().doc);
    const written = [];
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async text => { written.push(text); } } } });
    assert.equal(await writer.write('late'), 'copied');
    assert.deepEqual(written, ['late']);
  } finally {
    if (real) Object.defineProperty(globalThis, 'navigator', real);
    else delete globalThis.navigator;
  }
});
