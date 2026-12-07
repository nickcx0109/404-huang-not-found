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
  // G81: one holding and one following is no longer "they hold"; the line names each (see the per-AI tests below).
  assert.deepEqual({ ...line.update([{ order: 'hold' }, { order: 'follow' }], 1) }, { key: 'squad.order.each', visible: true }, 'one holding still shows a line');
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

const ai = (name, order, addressed = false) => ({ name, order, addressed });

test('different orders, going somewhere, fetching or a chosen AI name each AI (G81)', () => {
  const zh = new I18n();
  const en = new I18n({ locale: 'en' });
  const line = new SquadOrderLine();
  assert.deepEqual({ ...line.update([ai('AI 1', 'goto'), ai('AI 2', 'follow')], 0) }, { key: 'squad.order.each', visible: true });
  assert.equal(line.text(zh), 'AI 隊友　AI 1：守在指定地點　AI 2：跟著我');
  assert.equal(line.text(en), 'AI teammates — AI 1: holding there · AI 2: following');
  line.update([ai('AI 1', 'fetch'), ai('AI 2', 'hold')], 0);
  assert.equal(line.text(zh), 'AI 隊友　AI 1：去撿東西　AI 2：守在這裡');
  assert.equal(line.update([ai('AI 1', 'goto'), ai('AI 2', 'goto')], 0).key, 'squad.order.each', 'all sent somewhere is still each');
  line.update([ai('AI 1', 'follow'), ai('AI 2', 'follow', true)], 0);
  assert.equal(line.text(zh), 'AI 隊友　AI 1：跟著我　▶AI 2：跟著我（T 換下令對象）', 'T chose AI 2');
  assert.equal(line.text(en), 'AI teammates — AI 1: following · ▶ AI 2: following (T: next)');
});

test('everyone holding is still the old one-line hold, and all following after any order shows the follow line', () => {
  const line = new SquadOrderLine();
  line.update([ai('AI 1', 'goto'), ai('AI 2', 'follow')], 0);
  assert.equal(line.update([ai('AI 1', 'follow'), ai('AI 2', 'follow')], 0).key, 'squad.order.follow');
  assert.equal(line.text(new I18n()), 'AI 隊友：跟著我');
  line.update([ai('AI 1', 'hold'), ai('AI 2', 'hold')], 3);
  assert.equal(line.text(new I18n()), 'AI 隊友：守在這裡（G 改回跟著我）');
  const fresh = new SquadOrderLine();
  fresh.update([ai('AI 1', 'follow', true)], 0);
  assert.equal(fresh.update([ai('AI 1', 'follow')], 0).key, null, 'only choosing someone and back gives no follow line');
});

test('the signature changes whenever the words would', () => {
  const line = new SquadOrderLine();
  line.update([ai('AI 1', 'goto'), ai('AI 2', 'follow')], 0);
  const first = line.signature;
  line.update([ai('AI 1', 'goto'), ai('AI 2', 'fetch')], 0);
  assert.notEqual(line.signature, first);
  const second = line.signature;
  line.update([ai('AI 1', 'goto'), ai('AI 2', 'fetch')], 0);
  assert.equal(line.signature, second);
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
