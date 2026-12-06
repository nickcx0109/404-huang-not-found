import test from 'node:test';
import assert from 'node:assert/strict';
import { StoryBeatWidget } from '../web/js/ui/hud/StoryBeatWidget.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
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
