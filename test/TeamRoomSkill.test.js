import test from 'node:test';
import assert from 'node:assert/strict';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { SnapshotStatus } from '../web/js/ui/hud/SnapshotStatus.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { ReadyRoomScreen } from '../web/js/ui/hud/ReadyRoomScreen.js';
import { RoomSkillChoice } from '../web/js/ui/hud/logic/RoomSkillChoice.js';
import { SkillPicker } from '../web/js/ui/hud/menu/SkillPicker.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

function fakeNode(tag) {
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', disabled: false, children: [], attributes: {}, onclick: null,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    remove() {},
    focus() {},
  };
  return node;
}

function status(room) {
  return new SnapshotStatus({ x: 0, z: 0, yaw: 0 }, { predictedAmmo: ammo => ammo, reloading: false,
    specOf: id => WeaponSpecs.standard().get(id) }).read(new NetworkedSession({ you: room.you, room }));
}

const withBot = [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }, { id: 'p3', name: 'AI 1', bot: true }];
const room = (you, { players = withBot, state = 'lobby', botSkill } = {}) => {
  const message = { t: 'room', code: 'AB2C', you, host: 'p1', level: 'ch1', state, players };
  if (botSkill !== undefined) message.botSkill = botSkill;
  return status(message);
};
const pressed = screen => [...screen.skill.buttons].filter(([, button]) => button.attributes['aria-pressed'] === 'true')
  .map(([level]) => level);

test('RoomSkillChoice shows the room’s level and only asks for another known one (G80)', () => {
  const choice = new RoomSkillChoice(SkillPicker.LEVELS);
  const asked = [];
  choice.handler = level => asked.push(level);
  assert.equal(choice.get('aiSkill'), 'normal');
  assert.equal(choice.set('aiSkill', 'expert'), 'normal', 'the server decides what is shown');
  assert.equal(choice.set('aiSkill', 'normal'), 'normal');
  assert.equal(choice.set('aiSkill', 'godlike'), 'normal');
  assert.deepEqual(asked, ['expert']);
  assert.equal(choice.show('expert'), true);
  assert.equal(choice.show('expert'), false);
  assert.equal(choice.get(), 'expert');
  assert.equal(choice.show(undefined), true, 'an older server sends none: normal');
  assert.equal(choice.get(), 'normal');
});

test('SnapshotStatus reads room.botSkill, normal when absent', () => {
  assert.equal(room('p1', { botSkill: 'novice' }).botSkill, 'novice');
  assert.equal(room('p1').botSkill, 'normal');
});

test('the host sees the AI skill row once the room has an AI seat, and pressing a level asks the server', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  const asked = [];
  screen.onSkill(level => asked.push(level));
  screen.sync(room('p1', { players: [{ id: 'p1', name: 'Ann' }] }));
  assert.equal(screen.skill.el.hidden, true, 'no AI seat, nothing to choose');
  screen.sync(room('p1', { botSkill: 'normal' }));
  assert.equal(screen.skill.el.hidden, false);
  assert.equal(screen.skill.label.textContent, 'AI 身手');
  assert.deepEqual(pressed(screen), ['normal']);
  assert.deepEqual([...screen.skill.buttons.values()].map(button => button.disabled), [false, false, false]);
  assert.equal(screen.skillHostNote.hidden, true);
  screen.skill.buttons.get('expert').onclick();
  assert.deepEqual(asked, ['expert']);
  assert.deepEqual(pressed(screen), ['normal'], 'unchanged until the server answers');
  screen.sync(room('p1', { botSkill: 'expert' }));
  assert.deepEqual(pressed(screen), ['expert']);
  assert.equal(screen.skill.note.textContent, zhTW['solo.skill.note.expert']);
});

test('a guest sees the chosen level under disabled buttons and 「由房主選擇」', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  const asked = [];
  screen.onSkill(level => asked.push(level));
  screen.sync(room('p2', { players: withBot.slice(0, 2) }));
  assert.equal(screen.skill.el.hidden, true, 'the host also needs an AI seat to see the skill row');
  screen.sync(room('p2', { botSkill: 'novice' }));
  assert.equal(screen.skill.el.hidden, false);
  assert.deepEqual(pressed(screen), ['novice']);
  assert.deepEqual([...screen.skill.buttons.values()].map(button => button.disabled), [true, true, true]);
  assert.equal(screen.skillHostNote.hidden, false);
  assert.equal(screen.skillHostNote.textContent, '由房主選擇。');
  screen.skill.buttons.get('expert').onclick();
  assert.deepEqual(asked, []);
  assert.deepEqual(pressed(screen), ['novice']);
});

test('a starting room locks the row; the regroup room has none', () => {
  const screen = new TeamRoomScreen({ createElement: fakeNode });
  const starting = room('p1', { state: 'playing', botSkill: 'expert' });
  assert.equal(starting.state, 'starting');
  screen.sync(starting);
  assert.equal(screen.skill.el.hidden, false);
  assert.deepEqual([...screen.skill.buttons.values()].map(button => button.disabled), [true, true, true]);
  const ready = new ReadyRoomScreen({ createElement: fakeNode });
  ready.sync(room('p1', { state: 'regroup', botSkill: 'expert' }));
  assert.equal(ready.skill.el.hidden, true);
});

test('the AI skill row follows the language', () => {
  const i18n = new I18n({ locale: 'zh-TW' });
  const screen = new TeamRoomScreen({ createElement: fakeNode }, { i18n });
  screen.sync(room('p2', { botSkill: 'expert' }));
  i18n.setLocale('en');
  assert.equal(screen.skill.label.textContent, 'AI skill');
  assert.equal(screen.skill.buttons.get('expert').textContent, 'Expert');
  assert.equal(screen.skillHostNote.textContent, 'The host chooses.');
});

test('the team room’s AI skill strings exist in both languages', () => {
  for (const table of [zhTW, en]) assert.equal(typeof table['team.skillHostOnly'], 'string');
});
