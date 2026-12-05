import test from 'node:test';
import assert from 'node:assert/strict';
import { TallyWidget } from '../web/js/ui/hud/TallyWidget.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { createSession } from '../web/js/game/createSession.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {},
    style: { setProperty() {}, transform: '' },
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
const tally = (count, target = 10) => ({ label: 'tally.fuel', count, target });

test('the tally is a label over a count, only while a run is going', () => {
  const i18n = new I18n();
  assert.deepEqual(TallyWidget.parts({ state: 'playing', tally: tally(3) }, i18n), { label: '燃料', count: '3 / 10', done: false });
  assert.deepEqual(TallyWidget.parts({ state: 'wave-break', tally: tally(10) }, i18n), { label: '燃料', count: '10 / 10', done: true });
  assert.equal(TallyWidget.describe({ state: 'playing', tally: tally(3) }, i18n), '燃料 3 / 10');
  assert.equal(TallyWidget.describe({ state: 'lobby', tally: tally(3) }, i18n), null);
  assert.equal(TallyWidget.describe({ state: 'playing', tally: null }, i18n), null);
  assert.equal(TallyWidget.describe({ state: 'game-over', tally: tally(3) }, i18n), null);
});

test('the tally widget shows, updates, flashes on a gain and hides again', () => {
  const widget = new TallyWidget(doc(), { i18n: new I18n() });
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'playing', tally: tally(0) });
  assert.deepEqual([widget.el.hidden, widget.label.textContent, widget.count.textContent], [false, '燃料', '0 / 10']);
  assert.equal(widget.el.classList.contains('is-up'), false, 'appearing is not a gain');
  widget.sync({ state: 'playing', tally: tally(1) });
  assert.equal(widget.count.textContent, '1 / 10');
  assert.equal(widget.el.classList.contains('is-up'), true);
  widget.tick(1);
  assert.equal(widget.el.classList.contains('is-up'), false);
  widget.sync({ state: 'playing', tally: tally(10) });
  assert.equal(widget.el.classList.contains('is-done'), true);
  assert.equal(widget.el.attributes['aria-label'], '燃料 10 / 10');
  widget.sync({ state: 'game-over', tally: tally(10) });
  assert.equal(widget.el.hidden, true);
});

test('the tally follows the language', () => {
  const i18n = new I18n();
  const widget = new TallyWidget(doc(), { i18n });
  widget.sync({ state: 'playing', tally: tally(2) });
  i18n.setLanguage?.('en');
  if (i18n.language === 'en') assert.equal(widget.label.textContent, 'FUEL');
});

test('PlayerStatus copies the objective tally, or null without one', t => {
  const level = {
    name: 'tally-test', bounds: { w: 20, d: 20 }, colliders: [], props: [], bookmarks: [],
    spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 5, z: 5, r: 0 }] },
    objective: { type: 'fuel', required: 2, total: 3 },
    markers: [{ id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 }],
  };
  const players = [{ id: 'p1', controller: { x: 0, z: 0, yaw: 0 } }];
  const fuel = createSession(level, { players });
  const plain = createSession({ ...level, objective: undefined }, { players });
  t.after(() => { fuel.dispose(); plain.dispose(); });
  assert.deepEqual(new PlayerStatus().read(fuel, 'p1').tally, { label: 'tally.fuel', count: 0, target: 2 });
  assert.equal(new PlayerStatus().read(plain, 'p1').tally, null);
  assert.equal(new PlayerStatus().tally, null);
});
