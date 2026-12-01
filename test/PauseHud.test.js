import test from 'node:test';
import assert from 'node:assert/strict';
import { PauseHud } from '../web/js/ui/hud/PauseHud.js';
import { Settings } from '../web/js/core/Settings.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', innerHTML: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0, style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); child.parentElement = node; return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() { node.focused++; },
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode, pointerLockElement: null, addEventListener() {}, removeEventListener() {} });

test('the unlocked-mouse screen says the game is on until the player has played, then it is a pause', () => {
  const i18n = new I18n();
  assert.deepEqual(PauseHud.describe(false, i18n), { title: '遊戲開始', resume: '進入遊戲' });
  assert.deepEqual(PauseHud.describe(true, i18n), { title: '暫停', resume: '繼續遊戲' });
  const doc = fakeDoc();
  const store = new Map();
  const settings = new Settings({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const pause = new PauseHud(doc, settings, null, { i18n });
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.el.hidden, false, 'the game began while the mouse was free');
  assert.equal(pause.resumeButton.textContent, '進入遊戲');
  doc.pointerLockElement = {};
  pause.setStartVisible(false);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.el.hidden, true);
  doc.pointerLockElement = null;
  pause.setStartVisible(true);
  pause.sync({ state: 'playing', connection: 'open' });
  assert.equal(pause.resumeButton.textContent, '繼續遊戲', 'after playing, a free mouse is a pause');
  pause.dispose();
});
