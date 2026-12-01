import test from 'node:test';
import assert from 'node:assert/strict';
import { FocusRing } from '../web/js/ui/hud/menu/FocusRing.js';
import { ScreenWidget } from '../web/js/ui/hud/ScreenWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';

function control(extra = {}) {
  const node = { focused: 0, offsetParent: {}, tabIndex: 0, focus() { node.focused++; }, ...extra };
  return node;
}
const rootOf = controls => ({ querySelectorAll: () => controls });
const key = (name, extra = {}) => ({ key: name, target: null, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra });
const matching = (...selectors) => ({ matches: selector => selectors.some(own => selector.includes(own)) });

test('the focus ring walks the controls that can take the focus and wraps around', () => {
  const [a, hidden, optedOut, b] = [control(), control({ offsetParent: null }), control({ tabIndex: -1 }), control()];
  const root = rootOf([a, hidden, optedOut, b]);
  assert.deepEqual(FocusRing.controls(root), [a, b], 'not what is in a hidden tab, not what opted out');
  const doc = { activeElement: null };
  assert.equal(FocusRing.move(root, doc, 1), true);
  assert.equal(a.focused, 1, 'from outside, forward starts at the first');
  FocusRing.move(root, doc, -1);
  assert.equal(b.focused, 1, 'and back starts at the last');
  doc.activeElement = b;
  FocusRing.move(root, doc, 1);
  assert.equal(a.focused, 2, 'past the last comes the first');
  doc.activeElement = a;
  FocusRing.move(root, doc, -1);
  assert.equal(b.focused, 2);
  assert.equal(FocusRing.move(rootOf([]), doc, 1), false);
  assert.equal(FocusRing.move(null, doc, 1), false);
});

test('Tab always moves; the arrow keys give way to controls that use them', () => {
  assert.equal(FocusRing.stepFor(key('Tab')), 1);
  assert.equal(FocusRing.stepFor(key('Tab', { shiftKey: true })), -1);
  assert.equal(FocusRing.stepFor(key('ArrowDown')), 1);
  assert.equal(FocusRing.stepFor(key('ArrowUp')), -1);
  assert.equal(FocusRing.stepFor(key('ArrowRight')), 1);
  assert.equal(FocusRing.stepFor(key('ArrowLeft')), -1);
  assert.equal(FocusRing.stepFor(key('a')), 0);
  assert.equal(FocusRing.stepFor(key('ArrowDown', { target: matching('input[type="range"]') })), 0, 'a slider keeps its arrows');
  assert.equal(FocusRing.stepFor(key('ArrowLeft', { target: matching('input') })), 0, 'a text field keeps its caret');
  assert.equal(FocusRing.stepFor(key('ArrowRight', { target: matching('[role="tab"]') })), 0, 'a tab strip moves along itself');
  assert.equal(FocusRing.stepFor(key('ArrowDown', { target: matching('[role="tab"]') })), 1, 'but lets go downwards');
  assert.equal(FocusRing.stepFor(key('Tab', { target: matching('input[type="range"]', 'input') })), 1);
});

test('a full-screen screen keeps Tab and the arrows inside itself while it shows', () => {
  const listeners = [];
  const node = () => {
    const el = { hidden: false, className: '', children: [], attributes: {}, textContent: '',
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      appendChild(child) { el.children.push(child); return child; }, setAttribute(name, value) { el.attributes[name] = value; },
      addEventListener() {}, remove() {}, focused: 0, focus() { el.focused++; }, offsetParent: {}, tabIndex: 0 };
    return el;
  };
  const doc = { createElement: node, activeElement: null,
    addEventListener: (type, listener) => listeners.push(listener),
    removeEventListener: (type, listener) => listeners.splice(listeners.indexOf(listener), 1) };
  class TwoButtons extends ScreenWidget {
    constructor() {
      super(doc, 'two', null, { i18n: new I18n() });
      this.other = this.part('button', 'other', this.panel);
      this.el.querySelectorAll = () => [this.button, this.other];
    }
    static describe(status) { return status.show ? { title: 't', summary: 's', hint: 'h', action: 'a' } : null; }
  }
  const screen = new TwoButtons();
  const press = event => { for (const listener of [...listeners]) listener(event); return event; };
  assert.equal(press(key('Tab')).prevented, false, 'a hidden screen takes no keys');
  screen.sync({ show: true });
  assert.equal(screen.button.focused, 1, 'the main button has the focus when the screen appears');
  doc.activeElement = screen.button;
  assert.equal(press(key('Tab')).prevented, true);
  assert.equal(screen.other.focused, 1);
  doc.activeElement = screen.other;
  press(key('ArrowDown'));
  assert.equal(screen.button.focused, 2, 'round again, never out to the page behind');
  assert.equal(press(key('Enter')).prevented, false, 'other keys are left alone');
  screen.dispose();
  assert.equal(listeners.length, 0);
});
