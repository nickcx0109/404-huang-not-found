import test from 'node:test';
import assert from 'node:assert/strict';
import { HackObjective } from '../web/js/game/objectives/HackObjective.js';
import { HoldOutObjective } from '../web/js/game/objectives/HoldOutObjective.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { ObjectiveWidget } from '../web/js/ui/hud/ObjectiveWidget.js';
import { ObjectiveBarWidget } from '../web/js/ui/hud/ObjectiveBarWidget.js';
import { SurvivalHud } from '../web/js/ui/hud/SurvivalHud.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { en } from '../web/js/i18n/locales/en.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {}, className: '',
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

test('HackObjective is a hold-out whose status is a progress from 0 to 1', () => {
  const hack = new HackObjective({ seconds: 100, label: 'objective.hackGate' });
  assert.ok(hack instanceof HoldOutObjective);
  assert.deepEqual(hack.status, { label: 'objective.hackGate', progress: 0 });
  assert.equal('seconds' in hack.status, false, 'no countdown');
  let won = 0;
  const session = { win: () => won++ };
  hack.update(25, session);
  assert.equal(hack.status.progress, 0.25);
  hack.update(50, session);
  assert.equal(hack.status.progress, 0.75);
  assert.equal(won, 0);
  hack.update(25, session);
  assert.equal(hack.status.progress, 1);
  assert.equal(won, 1, 'it still wins when the time is up');
  hack.update(10, session);
  assert.equal(hack.status.progress, 1, 'never above 1');
  assert.throws(() => new HackObjective({ seconds: 0 }), RangeError);
});

test('the registry builds a hack and the hold-out stays a countdown', () => {
  const objectives = Objectives.standard();
  assert.ok(objectives.create({ type: 'hack', seconds: 60 }) instanceof HackObjective);
  const hold = objectives.create({ type: 'hold', seconds: 60 });
  assert.equal(hold instanceof HackObjective, false);
  assert.equal(hold.status.seconds, 60);
});

test('the bar reads a label and a whole percentage, only during a run', () => {
  const i18n = new I18n();
  const objective = { label: 'objective.hackGate', progress: 0.426 };
  assert.deepEqual(ObjectiveBarWidget.parts({ state: 'playing', objective }, i18n), { label: '破解大門門鎖', percent: 42 });
  assert.equal(ObjectiveBarWidget.parts({ state: 'wave-break', objective }, i18n).percent, 42);
  assert.equal(ObjectiveBarWidget.parts({ state: 'lobby', objective }, i18n), null);
  assert.equal(ObjectiveBarWidget.parts({ state: 'playing', objective: null }, i18n), null);
  assert.equal(ObjectiveBarWidget.parts({ state: 'playing', objective: { label: 'x', seconds: 5 } }, i18n), null, 'a clock is not a bar');
  assert.equal(ObjectiveBarWidget.parts({ state: 'playing', objective: { ...objective, progress: 0.999 } }, i18n).percent, 99, '100 only when done');
  assert.equal(ObjectiveBarWidget.parts({ state: 'playing', objective: { ...objective, progress: 7 } }, i18n).percent, 100);
});

test('the bar widget fills with the progress and hides without one', () => {
  const widget = new ObjectiveBarWidget(doc(), { i18n: new I18n() });
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'playing', objective: { label: 'objective.hackGate', progress: 0 } });
  assert.equal(widget.el.hidden, false);
  assert.deepEqual([widget.label.textContent, widget.percent.textContent], ['破解大門門鎖', '0%']);
  assert.equal(widget.fill.style.transform, 'scaleX(0)');
  widget.sync({ state: 'playing', objective: { label: 'objective.hackGate', progress: 0.5 } });
  assert.equal(widget.percent.textContent, '50%');
  assert.equal(widget.fill.style.transform, 'scaleX(0.5)');
  assert.equal(widget.el.attributes['aria-valuenow'], '50');
  assert.equal(widget.el.classList.contains('is-done'), false);
  widget.sync({ state: 'playing', objective: { label: 'objective.hackGate', progress: 1 } });
  assert.equal(widget.el.classList.contains('is-done'), true);
  widget.sync({ state: 'playing', objective: { label: 'GATE OPENS IN', seconds: 30 } });
  assert.equal(widget.el.hidden, true);
  widget.sync({ state: 'playing', objective: null });
  assert.equal(widget.el.hidden, true);
});

test('the countdown widget stays hidden for a progress status, and the bar for a countdown', () => {
  const i18n = new I18n();
  const clock = new ObjectiveWidget(doc(), { i18n });
  const bar = new ObjectiveBarWidget(doc(), { i18n });
  const hack = { state: 'playing', objective: { label: 'objective.hackGate', progress: 0.3 } };
  const hold = { state: 'playing', objective: { label: 'GATE OPENS IN', seconds: 40 } };
  clock.sync(hack);
  bar.sync(hack);
  assert.deepEqual([clock.el.hidden, bar.el.hidden], [true, false]);
  clock.sync(hold);
  bar.sync(hold);
  assert.deepEqual([clock.el.hidden, bar.el.hidden], [false, true]);
  assert.equal(ObjectiveWidget.describe(hack, i18n), null);
});

test('both languages name the hack label, and the HUD composes the bar', () => {
  assert.equal(zhTW['objective.hackGate'], '破解大門門鎖');
  assert.equal(en['objective.hackGate'], 'HACKING THE GATE LOCK');
  const hud = { doc: doc(), i18n: new I18n(), widgets: [], add(widget) { this.widgets.push(widget); return this; } };
  SurvivalHud.compose(hud, { lobby: { el: fakeNode('div') } });
  assert.ok(hud.widgets.some(widget => widget instanceof ObjectiveBarWidget));
});
