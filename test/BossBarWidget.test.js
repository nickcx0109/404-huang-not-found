import test from 'node:test';
import assert from 'node:assert/strict';
import { BossBarWidget } from '../web/js/ui/hud/BossBarWidget.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const classes = new Set();
  let transform = '';
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {}, writes: 0,
    style: { setProperty() {}, get transform() { return transform; }, set transform(value) { transform = value; node.writes++; } },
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
const i18n = () => new I18n({ dictionaries: { 'zh-TW': { 'boss.name': '巨獸' }, en: { 'boss.name': 'THE BRUTE' } } });
const gauge = (value, phase = 1, max = 1000) => ({ label: 'boss.name', value, max, phase });
const playing = g => ({ state: 'playing', gauge: g });

test('the boss bar is hidden without a gauge or outside a running game', () => {
  const widget = new BossBarWidget(doc(), { i18n: i18n() });
  assert.equal(widget.el.hidden, true);
  assert.ok(widget.el.className.includes('hud-boss'));
  widget.sync(playing(null));
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'lobby', gauge: gauge(1000) });
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'wave-break', gauge: gauge(1000) });
  assert.equal(widget.el.hidden, false);
  widget.sync({ state: 'victory', gauge: gauge(0) });
  assert.equal(widget.el.hidden, true);
  assert.equal(BossBarWidget.shown({ state: 'playing' }), null, 'a status without the field');
});

test('the bar shows the name and fills by value / max, writing only on a change', () => {
  const widget = new BossBarWidget(doc(), { i18n: i18n() });
  widget.sync(playing(gauge(1000)));
  assert.deepEqual([widget.el.hidden, widget.name.textContent, widget.el.attributes['aria-label']], [false, '巨獸', '巨獸']);
  assert.equal(widget.fill.style.transform, 'scaleX(1)');
  widget.sync(playing(gauge(250)));
  assert.equal(widget.fill.style.transform, 'scaleX(0.25)');
  const writes = widget.fill.writes;
  widget.sync(playing(gauge(250)));
  widget.sync(playing(gauge(250.0001)));
  assert.equal(widget.fill.writes, writes, 'no DOM write while the bar would not move');
  widget.sync(playing(gauge(-20)));
  assert.equal(widget.fill.style.transform, 'scaleX(0)', 'never below empty');
  widget.sync(playing(gauge(1500)));
  assert.equal(widget.fill.style.transform, 'scaleX(1)', 'never above full');
});

test('the name follows the language', () => {
  const language = i18n();
  const widget = new BossBarWidget(doc(), { i18n: language });
  widget.sync(playing(gauge(800)));
  assert.equal(widget.name.textContent, '巨獸');
  language.setLocale('en');
  assert.equal(widget.name.textContent, 'THE BRUTE');
  assert.equal(widget.el.attributes['aria-label'], 'THE BRUTE');
});

test('the bar flashes when the value drops, not when it appears or rises, and the flash wears off', () => {
  const widget = new BossBarWidget(doc(), { i18n: i18n() });
  widget.sync(playing(gauge(1000)));
  assert.equal(widget.el.classList.contains('is-hit'), false, 'appearing is not a hit');
  widget.sync(playing(gauge(900)));
  assert.equal(widget.el.classList.contains('is-hit'), true);
  widget.tick(1);
  assert.equal(widget.el.classList.contains('is-hit'), false);
  widget.sync(playing(gauge(950)));
  assert.equal(widget.el.classList.contains('is-hit'), false, 'a rise is not a hit');
  widget.sync(playing(null));
  widget.sync(playing(gauge(500)));
  assert.equal(widget.el.classList.contains('is-hit'), false, 'coming back after being hidden is not a hit');
});

test('the second phase gets its own look', () => {
  const widget = new BossBarWidget(doc(), { i18n: i18n() });
  widget.sync(playing(gauge(600, 1)));
  assert.equal(widget.el.classList.contains('is-enraged'), false);
  widget.sync(playing(gauge(500, 2)));
  assert.equal(widget.el.classList.contains('is-enraged'), true);
  widget.sync(playing(gauge(1000, 1)));
  assert.equal(widget.el.classList.contains('is-enraged'), false);
});
