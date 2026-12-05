import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CarryNotice } from '../web/js/ui/hud/logic/CarryNotice.js';
import { CarryWidget } from '../web/js/ui/hud/CarryWidget.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { SurvivalHud } from '../web/js/ui/hud/SurvivalHud.js';
import { TallyWidget } from '../web/js/ui/hud/TallyWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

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

test('CarryNotice shows the carried key only while a run is going', () => {
  assert.equal(CarryNotice.keyOf({ state: 'playing', carrying: 'carry.fuel' }), 'carry.fuel');
  assert.equal(CarryNotice.keyOf({ state: 'wave-break', carrying: 'carry.fuel' }), 'carry.fuel');
  assert.equal(CarryNotice.keyOf({ state: 'playing', carrying: null }), null);
  assert.equal(CarryNotice.keyOf({ state: 'game-over', carrying: 'carry.fuel' }), null);
  assert.equal(CarryNotice.keyOf({ state: 'lobby', carrying: 'carry.fuel' }), null);
  assert.equal(CarryNotice.keyOf({ state: 'playing', carrying: '' }), null);
  assert.equal(CarryNotice.keyOf({ state: 'playing' }), null, 'a status without the field');
  assert.equal(CarryNotice.keyOf(null), null);
});

test('CarryNotice reports changes and the moment the line appears', () => {
  const notice = new CarryNotice();
  assert.equal(notice.read({ state: 'playing', carrying: null }), false, 'hidden stays hidden');
  assert.equal(notice.read({ state: 'playing', carrying: 'carry.fuel' }), true);
  assert.deepEqual([notice.key, notice.appeared], ['carry.fuel', true]);
  assert.equal(notice.read({ state: 'playing', carrying: 'carry.fuel' }), false, 'nothing new while it stays on the back');
  assert.equal(notice.appeared, false);
  assert.equal(notice.read({ state: 'playing', carrying: 'carry.other' }), true);
  assert.equal(notice.appeared, false, 'a different thing is a change, not a fresh appearance');
  assert.equal(notice.read({ state: 'playing', carrying: null }), true);
  assert.deepEqual([notice.key, notice.appeared], [null, false]);
});

test('CarryWidget shows the line while a barrel is on the back, pops in once and hides when it is gone', () => {
  const widget = new CarryWidget(doc(), { i18n: new I18n() });
  assert.equal(widget.el.hidden, true);
  assert.equal(widget.el.attributes.role, 'status');
  assert.equal(widget.icon.attributes['aria-hidden'], 'true');
  widget.sync({ state: 'playing', carrying: null });
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'playing', carrying: 'carry.fuel' });
  assert.deepEqual([widget.el.hidden, widget.text.textContent, widget.el.attributes['aria-label']],
    [false, '背著燃料桶', '背著燃料桶']);
  assert.equal(widget.el.classList.contains('is-in'), true);
  widget.tick(1);
  assert.equal(widget.el.classList.contains('is-in'), false);
  assert.equal(widget.el.classList.contains('is-awake'), true, 'it never fades while shown');
  widget.sync({ state: 'playing', carrying: 'carry.fuel' });
  assert.equal(widget.el.classList.contains('is-in'), false, 'no pop while it stays');
  widget.sync({ state: 'playing', carrying: null });
  assert.deepEqual([widget.el.hidden, widget.text.textContent], [true, '']);
  widget.sync({ state: 'playing', carrying: 'carry.fuel' });
  widget.sync({ state: 'game-over', carrying: 'carry.fuel' });
  assert.equal(widget.el.hidden, true, 'gone on the result screen');
  widget.dispose();
});

test('CarryWidget follows the language', () => {
  const i18n = new I18n();
  const widget = new CarryWidget(doc(), { i18n });
  widget.sync({ state: 'playing', carrying: 'carry.fuel' });
  i18n.setLocale('en');
  assert.equal(widget.text.textContent, 'CARRYING A FUEL BARREL');
  widget.dispose();
  i18n.setLocale('zh-TW');
  assert.equal(widget.text.textContent, 'CARRYING A FUEL BARREL', 'no redraw after dispose');
});

test('the carry line has text in both languages', () => {
  assert.equal(typeof zhTW['carry.fuel'], 'string');
  assert.equal(typeof en['carry.fuel'], 'string');
});

test('SurvivalHud.standard has the carry line, right after the tally, fed by PlayerStatus', () => {
  const elements = { '#start': fakeNode('div'), '#error': fakeNode('div'), '#info': fakeNode('div') };
  const root = { querySelector: selector => elements[selector], ownerDocument: { createElement: fakeNode, head: fakeNode('head') },
    appendChild() {} };
  const player = { id: 'me', position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
    damageable: { health: 100, maxHealth: 100, alive: true }, weapons: { current: null } };
  let carried = null;
  const session = { state: 'playing', wave: 1, canMove: false, objective: { carriedBy: id => (id === 'me' ? carried : null) },
    context: { time: 0, enemies: [], players: [player] } };
  const hud = SurvivalHud.standard(root, new EventBus(), 'me', { i18n: new I18n() });
  const index = hud.widgets.findIndex(widget => widget instanceof CarryWidget);
  assert.ok(index > 0);
  assert.ok(hud.widgets[index - 1] instanceof TallyWidget);
  const carry = hud.widgets[index];
  hud.updateGame(1 / 60, session);
  assert.equal(carry.el.hidden, true);
  carried = 'carry.fuel';
  hud.updateGame(1 / 60, session);
  assert.deepEqual([carry.el.hidden, carry.text.textContent], [false, '背著燃料桶']);
  carried = null;
  hud.updateGame(1 / 60, session);
  assert.equal(carry.el.hidden, true);
  hud.dispose();
});

test('the carry line has its own CSS section, animates only transform and calms down for reduced motion', () => {
  const css = readFileSync(new URL('../web/css/hud.css', import.meta.url), 'utf8');
  assert.match(css, /---- carry line/);
  const block = css.slice(css.indexOf('---- carry line'), css.indexOf('/* ---- crosshair'));
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b/i, 'only the HUD colour variables');
  for (const [, property] of block.matchAll(/transition:\s*([\w-]+)/g)) assert.equal(property, 'transform');
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced, /\.hud-carry\.is-in \.hud-carry__text/);
});
