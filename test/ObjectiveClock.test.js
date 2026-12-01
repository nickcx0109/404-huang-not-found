import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectiveWidget, OBJECTIVE_URGENT_SECONDS } from '../web/js/ui/hud/ObjectiveWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {}, vars: {},
    style: { setProperty: (name, value) => { node.vars[name] = value; }, transform: '' },
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener() {},
    remove() {},
  };
  return node;
}
const doc = () => ({ createElement: fakeNode });

test('the countdown is a label over a clock and turns urgent in the last seconds', () => {
  const i18n = new I18n();
  const objective = { label: 'GATE OPENS IN', seconds: 155 };
  assert.deepEqual(ObjectiveWidget.parts({ state: 'playing', objective }, i18n), { label: '大門開啟倒數', clock: '2:35', urgent: false });
  assert.equal(ObjectiveWidget.parts({ state: 'lobby', objective }, i18n), null);
  assert.equal(ObjectiveWidget.parts({ state: 'playing', objective: { ...objective, seconds: OBJECTIVE_URGENT_SECONDS } }, i18n).urgent, true);
  assert.equal(ObjectiveWidget.parts({ state: 'playing', objective: { ...objective, seconds: OBJECTIVE_URGENT_SECONDS + 1 } }, i18n).urgent, false);

  const widget = new ObjectiveWidget(doc(), { i18n });
  widget.sync({ state: 'playing', objective });
  assert.equal(widget.el.hidden, false);
  assert.deepEqual([widget.label.textContent, widget.clock.textContent], ['大門開啟倒數', '2:35']);
  assert.equal(widget.el.attributes['aria-label'], '大門開啟倒數 2:35', 'read out as one line');
  assert.equal(widget.el.classList.contains('is-urgent'), false);
  widget.sync({ state: 'playing', objective: { ...objective, seconds: 9 } });
  assert.equal(widget.clock.textContent, '0:09');
  assert.equal(widget.el.classList.contains('is-urgent'), true);
  widget.sync({ state: 'playing', objective: null });
  assert.equal(widget.el.hidden, true);
});
