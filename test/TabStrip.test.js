import test from 'node:test';
import assert from 'node:assert/strict';
import { TabStrip } from '../web/js/ui/hud/menu/TabStrip.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0, tabIndex: 0,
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
const fakeDoc = () => ({ createElement: fakeNode });
const key = name => ({ key: name, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} });

test('TabStrip shows one panel at a time and is one stop for the keyboard', () => {
  const i18n = new I18n();
  const chosen = [];
  const tabs = new TabStrip(fakeDoc(), [
    { id: 'general', labelKey: 'settings.tab.general' },
    { id: 'controls', labelKey: 'settings.tab.controls' },
    { id: 'audio', labelKey: 'settings.tab.audio' },
  ], { i18n, onSelect: id => chosen.push(id) });
  assert.equal(tabs.el.attributes.role, 'tablist');
  assert.equal(tabs.selected, 'general', 'the first tab opens');
  assert.deepEqual(tabs.ids.map(id => tabs.panel(id).hidden), [false, true, true]);
  assert.deepEqual(tabs.ids.map(id => tabs.button(id).tabIndex), [0, -1, -1], 'only the selected tab is in the Tab order');
  assert.deepEqual(tabs.ids.map(id => tabs.button(id).textContent), ['一般', '操作', '音訊']);

  assert.equal(tabs.select('audio'), true);
  assert.equal(tabs.select('audio'), false);
  assert.equal(tabs.select('no-such-tab'), false);
  assert.deepEqual(tabs.ids.map(id => tabs.panel(id).hidden), [true, true, false]);
  assert.equal(tabs.button('audio').attributes['aria-selected'], 'true');
  assert.equal(tabs.button('general').attributes['aria-selected'], 'false');
  tabs.button('controls').onclick();
  assert.deepEqual(chosen, ['audio', 'controls']);

  const right = key('ArrowRight');
  tabs.button('controls').dispatch('keydown', right);
  assert.equal(tabs.selected, 'audio');
  assert.equal(right.prevented, true);
  assert.equal(tabs.button('audio').focused, 1, 'the focus follows the selection');
  tabs.button('audio').dispatch('keydown', key('ArrowRight'));
  assert.equal(tabs.selected, 'general', 'the row wraps around');
  tabs.button('general').dispatch('keydown', key('End'));
  assert.equal(tabs.selected, 'audio');
  const down = key('ArrowDown');
  tabs.button('audio').dispatch('keydown', down);
  assert.equal(down.prevented, false, 'up and down are left to the screen');
  assert.equal(TabStrip.neighbour(['a', 'b'], 'a', 'ArrowLeft'), 'b');
  assert.equal(TabStrip.neighbour(['a', 'b'], 'b', 'Home'), 'a');
  assert.equal(TabStrip.neighbour(['a', 'b'], 'zz', 'ArrowLeft'), null);
  i18n.setLocale('en');
  tabs.retranslate();
  assert.deepEqual(tabs.ids.map(id => tabs.button(id).textContent), ['General', 'Controls', 'Audio']);
});
