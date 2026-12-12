import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ObjectiveCornerWidget } from '../web/js/ui/hud/ObjectiveCornerWidget.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { EndlessObjective } from '../web/js/game/objectives/EndlessObjective.js';
import { LevelData } from '../web/js/LevelData.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { en } from '../web/js/i18n/locales/en.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';

function fakeNode() {
  const node = {
    hidden: false, textContent: '', children: [], className: '',
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild(child) { node.children.push(child); return child; },
    remove() {},
  };
  return node;
}
const doc = { createElement: fakeNode };

const LEVELS = {
  ch1: '目標：找到森林深處的吉普車',
  ch2: '目標：防守直到大門開啟',
  ch3: '目標：收集油桶到貨梯',
  ch3_2f: '目標：找到權限卡搭電梯上樓',
  ch3_roof: '目標：解決巨大殭屍',
};

test('each story level names its corner line in its own data, and both languages have it', () => {
  const zh = new I18n();
  const english = new I18n({ locale: 'en' });
  for (const [level, line] of Object.entries(LEVELS)) {
    const data = JSON.parse(readFileSync(new URL('../web/levels/' + level + '.json', import.meta.url), 'utf8'));
    const key = data.objective.cornerGoal;
    assert.ok(key, level + ' gives a cornerGoal');
    assert.equal(zh.t(key), line);
    assert.match(english.t(key), /^OBJECTIVE: /);
    assert.ok(key in zhTW && key in en);
  }
});

test('Objectives hands the level\'s cornerGoal to whatever objective it builds', () => {
  const objectives = Objectives.standard();
  assert.equal(objectives.create({ type: 'hold', seconds: 5, cornerGoal: 'corner.ch2' }).cornerGoal, 'corner.ch2');
  assert.equal(objectives.create({ type: 'hold', seconds: 5 }).cornerGoal, null, 'no key, no line');
  assert.equal(objectives.create(null).cornerGoal, null);
  assert.equal(new EndlessObjective().cornerGoal, null);
});

test('LevelData keeps the objective\'s cornerGoal', () => {
  const data = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
  assert.equal(new LevelData(data, 'ch2').objective.cornerGoal, 'corner.ch2');
});

test('PlayerStatus reads the corner key from the session\'s objective', () => {
  assert.equal(new PlayerStatus().cornerGoal, null);
  const objective = Objectives.standard().create({ type: 'hold', seconds: 5, cornerGoal: 'corner.ch2' });
  const status = new PlayerStatus();
  status.read({ state: 'lobby', objective, context: { time: 0, enemies: [], players: [], level: {} } }, 'me');
  assert.equal(status.cornerGoal, 'corner.ch2');
});

test('ObjectiveCornerWidget shows the level\'s line, follows the language, and hides when there is none', () => {
  const i18n = new I18n();
  assert.equal(ObjectiveCornerWidget.describe({ cornerGoal: null }, i18n), '');
  assert.equal(ObjectiveCornerWidget.describe({}, i18n), '', 'a status with no objective (online) shows nothing');
  const widget = new ObjectiveCornerWidget(doc, { i18n });
  assert.equal(widget.el.hidden, true);
  widget.sync({ cornerGoal: 'corner.ch1' });
  assert.equal(widget.el.hidden, false);
  assert.equal(widget.el.textContent, '目標：找到森林深處的吉普車');
  i18n.setLocale('en');
  assert.equal(widget.el.textContent, 'OBJECTIVE: FIND THE JEEP DEEP IN THE FOREST');
  widget.sync({ cornerGoal: null });
  assert.equal(widget.el.hidden, true);
});

test('SnapshotStatus shows the level\'s corner goal only while the game is in play', async () => {
  const { SnapshotStatus } = await import('../web/js/ui/hud/SnapshotStatus.js');
  const { NetworkedSession } = await import('../web/js/net/NetworkedSession.js');
  const { WeaponSpecs } = await import('../web/js/net/WeaponSpecs.js');
  const status = new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) });
  status.cornerGoalKey = 'corner.ch2';
  const view = new NetworkedSession({ you: 'p1', room: { t: 'room', code: 'AB2C', you: 'p1', level: 'ch2', state: 'lobby', players: [{ id: 'p1', name: 'Ann' }] } });
  assert.equal(status.read(view).cornerGoal, null, 'the team room');
  view.applySnapshot({ t: 'snapshot', tick: 1, time: 10, ack: -1, state: 'playing', wave: 1, kills: 0, players: [], enemies: [] });
  assert.equal(status.read(view).cornerGoal, 'corner.ch2', 'in play');
  view.applySnapshot({ t: 'snapshot', tick: 2, time: 20, ack: -1, state: 'victory', wave: 1, kills: 0, players: [], enemies: [] });
  assert.equal(status.read(view).cornerGoal, null, 'the result screen');
});
