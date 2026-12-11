import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamWidget } from '../web/js/ui/hud/TeamWidget.js';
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

test('the team HUD shows the face of the hero a teammate picked, else their initials', () => {
  const widget = new TeamWidget(fakeDoc(), { i18n: new I18n() });
  const mate = { id: 'p1', name: 'ANN', health: 80, maxHealth: 100, down: false, healing: false, hero: null };
  widget.sync({ mates: [mate] });
  assert.equal(widget.rows[0].avatar.textContent, 'AN');
  assert.equal(widget.rows[0].avatar.classList.contains('has-hero'), false);
  widget.sync({ mates: [{ ...mate, hero: 'C' }] });
  assert.equal(widget.rows[0].avatar.classList.contains('has-hero'), true);
  assert.match(widget.rows[0].avatar.innerHTML, /<img src="assets\/ui\/hero-c\.png"/, 'the portrait of the hero picked');
  widget.sync({ mates: [{ ...mate, hero: 'no-such-hero' }] });
  assert.equal(widget.rows[0].avatar.classList.contains('has-hero'), false, 'an unknown hero falls back to initials');
});
