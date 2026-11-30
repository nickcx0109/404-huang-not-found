import test from 'node:test';
import assert from 'node:assert/strict';
import { IntroTimeline } from '../web/js/ui/hud/logic/IntroTimeline.js';
import { IntroScreen } from '../web/js/ui/hud/IntroScreen.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, vars: {},
    style: { setProperty: (name, value) => { node.vars[name] = value; } },
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); child.parentElement = node; return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() {},
  };
  return node;
}

function fakeDoc() {
  const listeners = {};
  return {
    createElement: fakeNode,
    activeElement: null,
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    removeEventListener(type, listener) { listeners[type] = (listeners[type] ?? []).filter(item => item !== listener); },
    key(key) {
      const event = { key, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} };
      for (const listener of listeners.keydown ?? []) listener(event);
      return event;
    },
  };
}

/** A clock and a frame queue the test moves by hand. */
function fakeClock() {
  const clock = { ms: 0, queue: [], cancelled: 0 };
  clock.options = {
    now: () => clock.ms,
    schedule: callback => { clock.queue.push(callback); return callback; },
    cancel: handle => { clock.cancelled++; clock.queue = clock.queue.filter(item => item !== handle); },
    random: () => 0.5,
  };
  /** Moves time to `seconds` and runs the frame that was waiting. */
  clock.to = seconds => {
    clock.ms = seconds * 1000;
    const frames = clock.queue;
    clock.queue = [];
    for (const frame of frames) frame();
  };
  return clock;
}

test('IntroScreen walks through the phases on its own clock and calls onDone once', () => {
  const clock = fakeClock();
  let done = 0;
  const screen = new IntroScreen(fakeDoc(), () => { done++; }, { ...clock.options, timeline: new IntroTimeline() });
  assert.equal(screen.el.hidden, true);
  assert.equal(screen.skipHint.textContent, '按任意鍵跳過');
  assert.equal(screen.titleEl.children[0].textContent, '404');
  assert.equal(screen.titleEl.children[1].textContent, 'HUANG NOT FOUND');
  screen.enter();
  assert.equal(screen.el.hidden, false);
  assert.equal(screen.el.attributes['data-phase'], 'black');
  assert.equal(screen.sign.vars['--sign'], '0.00');
  assert.equal(screen.noise.vars['--noise'], '0.00');
  clock.to(1);
  assert.equal(screen.el.attributes['data-phase'], 'noise');
  assert.equal(screen.noise.vars['--noise'], '1.00');
  clock.to(2.5 + 3.2 * 0.5);
  assert.equal(screen.el.attributes['data-phase'], 'sign');
  assert.equal(screen.sign.vars['--sign'], '1.00', 'half way through, the sign holds');
  clock.to(6);
  assert.equal(screen.el.attributes['data-phase'], 'title');
  assert.equal(done, 0);
  clock.to(8.6);
  assert.equal(done, 1, 'the sequence ends by itself');
  assert.equal(screen.finished, true);
  assert.equal(clock.queue.length, 0, 'no frame is left waiting');
  screen.finish();
  clock.to(20);
  assert.equal(done, 1);
  assert.equal(screen.blocksBack, true);
  assert.equal(screen.hidesHints, true);
});

test('any key or a click skips the title sequence at once', () => {
  for (const skip of [screen => screen.onKey({ key: 'a' }), screen => screen.el.dispatch('pointerdown')]) {
    const clock = fakeClock();
    let done = 0;
    const screen = new IntroScreen(fakeDoc(), () => { done++; }, { ...clock.options, timeline: new IntroTimeline() });
    screen.enter();
    clock.to(0.2);
    skip(screen);
    assert.equal(done, 1);
    assert.equal(clock.queue.length, 0, 'the waiting frame is cancelled');
    clock.to(9);
    assert.equal(done, 1);
  }
  const i18n = new I18n();
  const screen = new IntroScreen(fakeDoc(), () => {}, { ...fakeClock().options, i18n, timeline: new IntroTimeline() });
  assert.equal(screen.onKey({ key: 'Escape' }), true, 'the screen takes every key');
  i18n.setLocale('en');
  assert.equal(screen.skipHint.textContent, 'Press any key to skip');
});
