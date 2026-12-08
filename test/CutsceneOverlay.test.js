import test from 'node:test';
import assert from 'node:assert/strict';
import { CutsceneOverlay } from '../web/js/cutscenes/CutsceneOverlay.js';

/**
 * Just enough of window and document for the overlay: listeners with capture, once and signal, and a key
 * event that goes window (capture) -> document (the page beneath: menus, pause screen, game) -> window (bubble).
 */
function fakePage(context) {
  const target = () => {
    const listeners = [];
    return {
      listeners,
      addEventListener(type, fn, options = {}) {
        const entry = { type, fn, capture: Boolean(options === true || options.capture), once: Boolean(options.once) };
        listeners.push(entry);
        options.signal?.addEventListener('abort', () => listeners.splice(listeners.indexOf(entry), 1));
      },
      removeEventListener(type, fn) {
        const index = listeners.findIndex(entry => entry.type === type && entry.fn === fn);
        if (index >= 0) listeners.splice(index, 1);
      },
      fire(type, event, capture) {
        for (const entry of listeners.filter(candidate => candidate.type === type && candidate.capture === capture)) {
          if (entry.once) listeners.splice(listeners.indexOf(entry), 1);
          entry.fn(event);
        }
      },
    };
  };
  const node = () => ({
    ...target(), className: '', hidden: false, innerHTML: '', children: [],
    append(...nodes) { this.children.push(...nodes); },
    remove() { this.removed = true; },
  });
  const win = target();
  const doc = { ...target(), createElement: node };
  const saved = { window: globalThis.window, document: globalThis.document };
  globalThis.window = win;
  globalThis.document = doc;
  context.after(() => Object.assign(globalThis, saved));
  const key = (type, name) => {
    const event = {
      key: name, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
    };
    win.fire(type, event, true);
    if (!event.stopped) doc.fire(type, event, true);
    if (!event.stopped) win.fire(type, event, false);
    return event;
  };
  return { win, doc, key, host: node() };
}

test('while a cutscene is up the page beneath gets no key presses, and Enter or Space cannot press its focused button', t => {
  const page = fakePage(t);
  const seen = [];
  page.doc.addEventListener('keydown', event => seen.push(event.key), true);
  const overlay = new CutsceneOverlay(page.host);
  for (const name of ['Enter', ' ', 'w', 'ArrowUp', 'Tab']) page.key('keydown', name);
  assert.deepEqual(seen, [], 'the pause screen under a cutscene must not move its focus or resume the game');
  assert.equal(page.key('keydown', 'Enter').defaultPrevented, true, 'no click on the button that has the focus');
  assert.equal(page.key('keydown', ' ').defaultPrevented, true);
  assert.equal(page.key('keyup', ' ').defaultPrevented, true, 'a button is pressed by Space on key up');
  overlay.close();
  page.key('keydown', 'Enter');
  assert.deepEqual(seen, ['Enter'], 'after the cutscene the page has its keys back');
});

test('a key let go during the cutscene still reaches the game, so no movement key stays held', t => {
  const page = fakePage(t);
  const released = [];
  page.win.addEventListener('keyup', event => released.push(event.key));
  const overlay = new CutsceneOverlay(page.host);
  page.key('keyup', 'w');
  assert.deepEqual(released, ['w']);
  overlay.close();
});

test('Esc still skips and Enter still starts a cutscene that waits for a click', async t => {
  const page = fakePage(t);
  const overlay = new CutsceneOverlay(page.host);
  let skips = 0;
  overlay.onSkip = () => skips++;
  page.key('keydown', 'Escape');
  assert.equal(skips, 1);
  let gestures = 0;
  const started = overlay.waitForStart(() => gestures++);
  page.key('keydown', 'Shift'); // another key first must not use up the wait
  page.key('keydown', 'Enter');
  await started;
  assert.equal(gestures, 1);
  page.key('keydown', 'Enter');
  assert.equal(gestures, 1, 'it starts once');
  overlay.close();
});
