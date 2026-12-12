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
    ...target(), className: '', hidden: false, innerHTML: '', children: [], style: {},
    append(...nodes) { this.children.push(...nodes); },
    remove() { this.removed = true; },
  });
  const win = target();
  const doc = { ...target(), createElement: node };
  const saved = { window: globalThis.window, document: globalThis.document };
  globalThis.window = win;
  globalThis.document = doc;
  context.after(() => Object.assign(globalThis, saved));
  const key = (type, name, repeat = false) => {
    const event = {
      key: name, repeat, defaultPrevented: false, stopped: false,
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

/** A clock and animation frames the test moves by hand. */
function fakeHold() {
  let time = 0;
  let step = null;
  return {
    hold: { now: () => time, requestFrame: next => { step = next; return 1; }, cancelFrame: () => { step = null; } },
    wait(seconds) {
      time += seconds;
      const next = step;
      step = null;
      next?.();
    },
  };
}

function skippable(t) {
  const page = fakePage(t);
  const clock = fakeHold();
  const overlay = new CutsceneOverlay(page.host, { hold: clock.hold });
  const skips = { count: 0 };
  overlay.onSkip = () => skips.count++;
  overlay.showSkipHint();
  return { page, clock, overlay, skips };
}

test('only holding Space for two seconds skips, and only once', t => {
  const { page, clock, overlay, skips } = skippable(t);
  page.key('keydown', 'Escape');
  page.key('keydown', ' ');
  clock.wait(1.5);
  page.key('keyup', ' ');
  clock.wait(1);
  assert.equal(skips.count, 0, 'letting go early empties the bar');
  page.key('keydown', ' ');
  clock.wait(1);
  page.key('keydown', ' ', true);
  assert.equal(overlay.skipHint.fill.style.transform, 'scaleX(0.5)');
  clock.wait(1);
  assert.equal(skips.count, 1);
  page.key('keydown', ' ', true);
  clock.wait(5);
  assert.equal(skips.count, 1, 'keeping it down does not skip again');
  overlay.close();
});

test('losing the focus empties the bar, and a key already held when the cutscene starts does not count', t => {
  const { page, clock, overlay, skips } = skippable(t);
  page.key('keydown', ' ', true);
  clock.wait(3);
  page.key('keydown', ' ');
  clock.wait(1);
  page.win.fire('blur', {}, false);
  clock.wait(3);
  assert.equal(skips.count, 0);
  overlay.close();
});

test('Space still down after the skip does not reach the page until it is let go', t => {
  const { page, overlay } = skippable(t);
  const seen = [];
  page.doc.addEventListener('keydown', event => seen.push(event.key), true);
  page.key('keydown', ' ');
  overlay.close();
  assert.equal(page.key('keydown', ' ', true).defaultPrevented, true);
  page.key('keyup', ' ');
  assert.deepEqual(seen, []);
  page.key('keydown', ' ');
  assert.deepEqual(seen, [' ']);
});

test('Space starts a cutscene that waits for a click, without counting towards a skip', async t => {
  const page = fakePage(t);
  const clock = fakeHold();
  const overlay = new CutsceneOverlay(page.host, { hold: clock.hold });
  let skips = 0;
  overlay.onSkip = () => skips++;
  let gestures = 0;
  const started = overlay.waitForStart(() => gestures++);
  page.key('keydown', 'Shift'); // another key first must not use up the wait
  page.key('keydown', ' ');
  await started;
  overlay.showSkipHint();
  page.key('keydown', ' ', true);
  clock.wait(3);
  assert.deepEqual([gestures, skips], [1, 0]);
  overlay.close();
});

test('the overlay words follow the chosen language', async t => {
  const { I18n } = await import('../web/js/i18n/I18n.js');
  const page = fakePage(t);
  const i18n = new I18n({ locale: 'en' });
  const overlay = new CutsceneOverlay(page.host, { i18n });
  assert.equal(overlay.skipHint.label.textContent, 'Hold Space to skip');
  overlay.waitForStart();
  const prompt = overlay.root.children.at(-1);
  const [title, hint] = prompt.children[0].children;
  assert.deepEqual([title.textContent, hint.textContent], ['Click to play', 'Hold Space to skip once it plays']);
  overlay.cancelStart();
  overlay.close();
  const zh = new CutsceneOverlay(fakePage(t).host, { i18n: new I18n({ locale: 'zh-TW' }) });
  assert.equal(zh.skipHint.label.textContent, '長按空白鍵跳過');
  zh.close();
});

test('canceling the start prompt releases it and stops listening for play keys', async t => {
  const page = fakePage(t);
  const overlay = new CutsceneOverlay(page.host);
  let gestures = 0;
  const started = overlay.waitForStart(() => gestures++);
  overlay.cancelStart();
  await started;
  page.key('keydown', 'Enter');
  overlay.root.children.at(-1).fire('click', {}, false);
  assert.equal(gestures, 0);
  overlay.close();
});

test('the "video cannot be played" notice follows the chosen language', async () => {
  const { I18n } = await import('../web/js/i18n/I18n.js');
  const { VideoPanel } = await import('../web/js/cutscenes/VideoPanel.js');
  const saved = globalThis.document;
  const make = () => ({ className: '', hidden: false, textContent: '', children: [], append(...n) { this.children.push(...n); } });
  globalThis.document = { createElement: make };
  try {
    const panel = new VideoPanel({ video: 'clip.mp4' }, file => file, new I18n({ locale: 'en' }));
    panel.failed = true;
    panel.build();
    assert.equal(panel.placeholder.textContent, 'Video cannot be played');
  } finally {
    globalThis.document = saved;
  }
});
