import test from 'node:test';
import assert from 'node:assert/strict';
import { PinnedAlertWidget } from '../web/js/ui/hud/PinnedAlertWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {},
    style: { setProperty() {}, transform: '' },
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null,
    remove() {},
  };
  return node;
}
const doc = () => ({ createElement: fakeNode });
const shown = widget => widget.lines.filter(line => !line.hidden).map(line => line.textContent);

test('the alert is hidden while nobody is pinned', () => {
  const widget = new PinnedAlertWidget(doc(), { i18n: new I18n() });
  assert.equal(widget.el.hidden, true);
  widget.sync({ pinnedMates: [] });
  assert.equal(widget.el.hidden, true);
  widget.sync({});
  assert.equal(widget.el.hidden, true, 'a status without the field is fine');
});

test('a pinned teammate gets the zh-TW line, then the English one when the language changes', () => {
  const i18n = new I18n();
  const widget = new PinnedAlertWidget(doc(), { i18n });
  widget.sync({ pinnedMates: ['BO'] });
  assert.equal(widget.el.hidden, false);
  assert.deepEqual(shown(widget), ['BO被撲倒了！快支援他']);
  i18n.setLocale('en');
  assert.deepEqual(shown(widget), ['BO IS PINNED - HELP THEM']);
  i18n.setLocale('zh-TW');
  assert.deepEqual(shown(widget), ['BO被撲倒了！快支援他']);
});

test('several pinned teammates stack one line each, and lines go as people are freed', () => {
  const widget = new PinnedAlertWidget(doc(), { i18n: new I18n() });
  widget.sync({ pinnedMates: ['ANN', 'BO'] });
  assert.deepEqual(shown(widget), ['ANN被撲倒了！快支援他', 'BO被撲倒了！快支援他']);
  widget.sync({ pinnedMates: ['BO'] });
  assert.deepEqual(shown(widget), ['BO被撲倒了！快支援他']);
  assert.equal(widget.lines.length, 2, 'line nodes are reused, not rebuilt');
  widget.sync({ pinnedMates: [] });
  assert.deepEqual(shown(widget), []);
  assert.equal(widget.el.hidden, true, 'freed: the alert disappears');
});

test('the widget only redraws when the names change', () => {
  const widget = new PinnedAlertWidget(doc(), { i18n: new I18n() });
  widget.sync({ pinnedMates: ['ANN'] });
  const line = widget.lines[0];
  line.textContent = 'untouched';
  widget.sync({ pinnedMates: ['ANN'] });
  assert.equal(line.textContent, 'untouched');
  widget.sync({ pinnedMates: ['BO'] });
  assert.equal(line.textContent, 'BO被撲倒了！快支援他');
});
