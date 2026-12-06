import test from 'node:test';
import assert from 'node:assert/strict';
import { StartCountdownWidget } from '../web/js/ui/hud/StartCountdownWidget.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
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
    addEventListener() {},
    remove() {},
  };
  return node;
}
const doc = () => ({ createElement: fakeNode });

test('the countdown is a label and a number, only in a running state with seconds left', () => {
  const zh = new I18n();
  assert.deepEqual(StartCountdownWidget.describe({ state: 'playing', graceSeconds: 3 }, zh),
    { label: '殭屍出現倒數', count: '3', aria: '殭屍 3 秒後出現' });
  const en = new I18n();
  en.setLocale('en');
  assert.deepEqual(StartCountdownWidget.describe({ state: 'playing', graceSeconds: 3 }, en),
    { label: 'ZOMBIES IN', count: '3', aria: 'Zombies in 3 seconds' });
  for (const status of [{ state: 'playing', graceSeconds: 0 }, { state: 'playing' }, { state: 'playing', graceSeconds: NaN },
    { state: 'starting', graceSeconds: 3 }, { state: 'hero-select', graceSeconds: 3 }, { state: 'game-over', graceSeconds: 3 }]) {
    assert.equal(StartCountdownWidget.describe(status, zh), null, JSON.stringify(status));
  }
});

test('the widget shows, ticks on each second, hides and follows the language', () => {
  const i18n = new I18n();
  const widget = new StartCountdownWidget(doc(), { i18n });
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'playing', graceSeconds: 5 });
  assert.deepEqual([widget.el.hidden, widget.count.textContent], [false, '5']);
  assert.equal(widget.el.classList.contains('is-tick'), false, 'appearing is not a tick');
  widget.sync({ state: 'playing', graceSeconds: 4 });
  assert.equal(widget.el.classList.contains('is-tick'), true);
  widget.tick(1);
  assert.equal(widget.el.classList.contains('is-tick'), false);
  i18n.setLocale('en');
  assert.equal(widget.label.textContent, 'ZOMBIES IN');
  widget.sync({ state: 'playing', graceSeconds: 0 });
  assert.equal(widget.el.hidden, true);
  widget.dispose();
});

const room = { t: 'room', code: 'AB2C', you: 'p1', level: 'ch2', state: 'playing', players: [{ id: 'p1', name: 'Ann' }] };

function read(snapshot) {
  const view = new NetworkedSession({ you: 'p1', room });
  view.applySnapshot(snapshot);
  return new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(view);
}

test('SnapshotStatus reads the snapshot grace, 0 when it is missing', () => {
  const base = { t: 'snapshot', tick: 1, time: 1000, state: 'playing', players: [], enemies: [] };
  assert.equal(read({ ...base, grace: 1 }).graceSeconds, 1);
  assert.equal(read(base).graceSeconds, 0);
});
