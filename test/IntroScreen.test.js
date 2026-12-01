import test from 'node:test';
import assert from 'node:assert/strict';
import { IntroTimeline } from '../web/js/ui/hud/logic/IntroTimeline.js';
import { IntroScreen } from '../web/js/ui/hud/IntroScreen.js';
import { MenuHud } from '../web/js/ui/hud/MenuHud.js';
import { Settings } from '../web/js/core/Settings.js';
import { PlayerProfile } from '../web/js/core/PlayerProfile.js';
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
  for (const shortcut of [{ key: 'F5' }, { key: 'F12' }, { key: 'r', ctrlKey: true }, { key: 'r', metaKey: true }]) {
    let ended = 0;
    const intro = new IntroScreen(fakeDoc(), () => { ended++; }, { ...fakeClock().options, timeline: new IntroTimeline() });
    intro.enter();
    assert.equal(intro.onKey(shortcut), false, 'a browser shortcut goes on to the browser');
    assert.equal(ended, 1, 'and still ends the sequence');
  }
  i18n.setLocale('en');
  assert.equal(screen.skipHint.textContent, 'Press any key to skip');
});

test('with less motion asked for, the sequence is the name alone and no static is drawn', () => {
  const clock = fakeClock();
  let done = 0;
  let drawn = 0;
  const doc = fakeDoc();
  const create = doc.createElement;
  doc.createElement = tag => {
    const node = create(tag);
    if (tag === 'canvas') node.getContext = () => { drawn++; return null; };
    return node;
  };
  const screen = new IntroScreen(doc, () => { done++; }, { ...clock.options, still: true });
  assert.deepEqual(screen.timeline.phases.map(phase => phase.id), ['title']);
  screen.enter();
  assert.equal(screen.el.attributes['data-phase'], 'title');
  assert.equal(screen.noise.vars['--noise'], '0.00');
  clock.to(1);
  clock.to(2);
  assert.equal(drawn, 0, 'the static canvas is never touched');
  clock.to(2.6);
  assert.equal(done, 1);

  const moving = new IntroScreen(doc, () => {}, { ...fakeClock().options, still: false, timeline: new IntroTimeline() });
  moving.enter();
  assert.equal(moving.timeline.phases.length, 4);
});

function menu({ name = '', intro = true, openMultiplayer = false } = {}) {
  const doc = fakeDoc();
  const store = new Map(name ? [['404.player-profile', JSON.stringify({ name, tag: '0427' })]] : []);
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const settings = new Settings(storage);
  const profile = new PlayerProfile(storage, { random: () => 0.0427 });
  const hud = new MenuHud(doc, null, { settings, i18n: new I18n(), profile, intro, openMultiplayer });
  hud.sync({ state: 'lobby' });
  return { doc, hud, profile };
}

/** The label of the screen now showing. */
const showing = hud => hud.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden)?.attributes['aria-label'];

test('after the title sequence a first-time player names themselves; a returning player gets the main menu', () => {
  const first = menu();
  assert.equal(first.hud.hints.el.hidden, true, 'no key hints under the sequence');
  assert.equal(first.doc.key('Escape').prevented, true, 'Esc skips it like any other key');
  assert.equal(showing(first.hud), '建立玩家檔案');
  assert.equal(first.hud.hints.el.hidden, false);
  assert.equal(first.hud.back(), false, 'the sequence is not something to go back to');
  first.hud.dispose();

  const returning = menu({ name: 'Kyle' });
  assert.equal(returning.doc.key(' ').prevented, true);
  assert.equal(showing(returning.hud), '404 HUANG NOT FOUND');
  assert.equal(returning.hud.back(), false);
  returning.hud.dispose();

  const plain = menu({ name: 'Kyle', intro: false });
  assert.equal(showing(plain.hud), '404 HUANG NOT FOUND', 'without the sequence the menu opens directly');
  assert.equal(plain.doc.key('a').prevented, false, 'ordinary screens leave other keys alone');
  plain.hud.dispose();
});

test('a page that asks for the multiplayer entry gets it after the name, and never the title sequence', () => {
  const guest = menu({ openMultiplayer: true });
  assert.equal(showing(guest.hud), '建立玩家檔案', 'a first-time player names themselves before entering a room');
  assert.equal(guest.hud.back(), false, 'and cannot slip past the name screen');
  const panel = guest.hud.el.children.find(node => node.attributes.role === 'dialog' && !node.hidden);
  const form = panel.children.find(node => node.className === 'hud-profile-form');
  form.children.find(node => node.tag === 'input').value = 'Kyle';
  form.children.find(node => node.tag === 'button').onclick();
  assert.equal(guest.profile.displayId, 'Kyle#0427');
  assert.equal(showing(guest.hud), '多人模式', 'then straight on to the multiplayer entry');
  assert.equal(guest.hud.back(), true);
  assert.equal(showing(guest.hud), '404 HUANG NOT FOUND', 'with the main menu behind it');
  guest.hud.dispose();

  const named = menu({ name: 'Kyle', openMultiplayer: true });
  assert.equal(showing(named.hud), '多人模式');
  assert.equal(named.hud.hints.el.hidden, false, 'no title sequence in the way');
  named.hud.dispose();
});
