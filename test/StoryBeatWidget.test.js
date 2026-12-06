import test from 'node:test';
import assert from 'node:assert/strict';
import { StoryBeatWidget } from '../web/js/ui/hud/StoryBeatWidget.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { SurvivalHud } from '../web/js/ui/hud/SurvivalHud.js';
import { BossBarWidget } from '../web/js/ui/hud/BossBarWidget.js';
import { EventCard } from '../web/js/ui/hud/EventCard.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', children: [], attributes: {}, removed: false,
    style: { setProperty() {}, transform: '' },
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null,
    remove() { node.removed = true; },
  };
  return node;
}
const doc = () => ({ createElement: fakeNode });

function record(events) {
  const log = [];
  events.on(EVENTS.ANNOUNCED, detail => log.push(['card', detail.text]));
  events.on(EVENTS.STORY_BEAT, detail => log.push(['beat', detail.beat]));
  return log;
}
const lift = (keycard, open) => ({ state: 'playing', access: { keycard, open }, gauge: null });
const boss = phase => ({ state: 'playing', access: null, gauge: { phase } });

test('StoryBeatWidget does nothing before it is bound', () => {
  const widget = new StoryBeatWidget(doc(), { i18n: new I18n() });
  widget.sync(lift(false, false));
  widget.sync(lift(true, true));
});

test('StoryBeatWidget announces the key card and the elevator in zh-TW, then in en', () => {
  const i18n = new I18n();
  const events = new EventBus();
  const log = record(events);
  const widget = new StoryBeatWidget(doc(), { i18n });
  widget.bind(events);
  widget.sync(lift(false, false));
  widget.sync(lift(true, true));
  assert.deepEqual(log, [['card', '拿到權限卡'], ['beat', 'keycard'], ['card', '電梯解鎖了'], ['beat', 'lift']]);

  i18n.setLocale('en');
  log.length = 0;
  widget.sync(lift(false, false));
  widget.sync(lift(true, true));
  assert.deepEqual(log, [['card', 'GOT THE KEY CARD'], ['beat', 'keycard'], ['card', 'ELEVATOR UNLOCKED'], ['beat', 'lift']]);
});

test('StoryBeatWidget announces the boss phase in both languages', () => {
  const i18n = new I18n();
  const events = new EventBus();
  const log = record(events);
  const widget = new StoryBeatWidget(doc(), { i18n });
  widget.bind(events);
  widget.sync(boss(1));
  widget.sync(boss(2));
  assert.deepEqual(log, [['card', '巨型殭屍暴怒了'], ['beat', 'bossPhase']]);
  i18n.setLocale('en');
  log.length = 0;
  widget.sync(boss(1));
  widget.sync(boss(2));
  assert.deepEqual(log, [['card', "IT'S ENRAGED"], ['beat', 'bossPhase']]);
});

test('StoryBeatWidget draws nothing and is removed on dispose', () => {
  const widget = new StoryBeatWidget(doc(), { i18n: new I18n() });
  assert.equal(widget.el.hidden, true);
  assert.equal(widget.el.attributes['aria-hidden'], 'true');
  widget.dispose();
  assert.equal(widget.el.removed, true);
});

test('both language tables have the three chapter 3 cards', () => {
  for (const key of ['card.keycard', 'card.liftOpen', 'card.bossPhase']) {
    for (const table of [zhTW, en]) {
      assert.equal(typeof table[key], 'string');
      assert.notEqual(table[key], '');
    }
  }
});

test('SurvivalHud.standard puts a StoryBeatWidget after the boss bar and shows the cards one after the other', () => {
  const elements = { '#start': fakeNode('div'), '#error': fakeNode('div'), '#info': fakeNode('div') };
  const root = { querySelector: selector => elements[selector], ownerDocument: { createElement: fakeNode, head: fakeNode('head') },
    appendChild() {} };
  const player = { id: 'me', position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
    damageable: { health: 100, maxHealth: 100, alive: true }, weapons: { current: null } };
  const access = { keycard: false, open: false };
  const session = { state: 'playing', wave: 1, canMove: false, objective: { accessStatus: access },
    context: { time: 0, enemies: [], players: [player] } };
  const hud = SurvivalHud.standard(root, new EventBus(), 'me', { i18n: new I18n() });
  const index = hud.widgets.findIndex(widget => widget instanceof StoryBeatWidget);
  assert.ok(index > 0);
  assert.ok(hud.widgets[index - 1] instanceof BossBarWidget);
  const card = hud.widgets.find(widget => widget instanceof EventCard);
  hud.updateGame(1 / 60, session);
  access.keycard = true;
  access.open = true;
  hud.updateGame(1 / 60, session);
  hud.updateGame(1 / 60, session);
  assert.equal(card.text.textContent, '拿到權限卡');
  for (let i = 0; i < 60; i++) hud.updateGame(0.05, session);
  assert.equal(card.text.textContent, '電梯解鎖了');
  hud.dispose();
});
