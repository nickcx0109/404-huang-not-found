import test from 'node:test';
import assert from 'node:assert/strict';
import { SquadOrderLine } from '../web/js/ui/hud/logic/SquadOrderLine.js';
import { SquadOrderWidget } from '../web/js/ui/hud/SquadOrderWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';

const hold = [{ order: 'hold' }, { order: 'hold' }];
const follow = [{ order: 'follow' }, { order: 'follow' }];

test('nothing shows before an order was ever given, or online where the records have no order', () => {
  const line = new SquadOrderLine();
  assert.deepEqual({ ...line.update(follow, 0.1) }, { key: null, visible: false });
  assert.deepEqual({ ...line.update([{}, {}], 0.1) }, { key: null, visible: false });
  assert.deepEqual({ ...line.update([], 0.1) }, { key: null, visible: false });
  assert.deepEqual({ ...line.update(undefined, 0.1) }, { key: null, visible: false });
});

test('holding keeps its line up; going back to following shows its line for two seconds', () => {
  const line = new SquadOrderLine();
  assert.deepEqual({ ...line.update(hold, 0) }, { key: 'squad.order.hold', visible: true });
  assert.deepEqual({ ...line.update(hold, 100) }, { key: 'squad.order.hold', visible: true }, 'for as long as they hold');
  assert.deepEqual({ ...line.update([{ order: 'hold' }, { order: 'follow' }], 1) }, { key: 'squad.order.hold', visible: true }, 'one holding is enough');
  assert.deepEqual({ ...line.update(follow, 0) }, { key: 'squad.order.follow', visible: true });
  assert.equal(line.update(follow, 1.9).visible, true);
  assert.equal(line.update(follow, 0.2).visible, false, 'two seconds later it is gone');
  assert.equal(line.update(follow, 5).key, null);
});

test('holding again during the follow line replaces it', () => {
  const line = new SquadOrderLine();
  line.update(hold, 0);
  line.update(follow, 0);
  assert.equal(line.update(hold, 0.5).key, 'squad.order.hold');
  assert.equal(line.update(hold, 10).key, 'squad.order.hold');
});

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {}, style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    remove() {},
  };
  return node;
}

test('the widget draws the line from the mates\' orders and changes the DOM only when the words change', () => {
  const i18n = new I18n();
  const widget = new SquadOrderWidget({ createElement: fakeNode }, { i18n });
  assert.equal(widget.el.hidden, true);
  assert.equal(widget.el.attributes.role, 'status');
  widget.sync({ mates: [{ order: 'follow' }] });
  widget.tick(0.1);
  assert.equal(widget.el.hidden, true);
  widget.sync({ mates: hold });
  widget.tick(0.1);
  assert.equal(widget.el.hidden, false);
  assert.equal(widget.text.textContent, 'AI 隊友：守在這裡（G 改回跟著我）');
  assert.equal(widget.el.classList.contains('is-awake'), true, 'pinned while holding');
  i18n.setLocale('en');
  assert.equal(widget.text.textContent, 'AI teammates: holding here (G to follow)');
  widget.sync({ mates: follow });
  widget.tick(0.1);
  assert.equal(widget.text.textContent, 'AI teammates: following you');
  widget.tick(2.1);
  assert.equal(widget.el.hidden, true);
  widget.sync({});
  widget.tick(0.1);
  assert.equal(widget.el.hidden, true, 'a status with no mates is fine');
});
