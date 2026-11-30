import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroCard } from '../web/js/ui/hud/menu/HeroCard.js';
import { HeroSelectScreen } from '../web/js/ui/hud/HeroSelectScreen.js';
import { TeamRoomScreen } from '../web/js/ui/hud/TeamRoomScreen.js';
import { HEROES } from '../web/js/game/heroes/heroes.js';
import { HERO_APPEARANCES } from '../web/js/play/heroAppearances.js';
import { I18n } from '../web/js/i18n/I18n.js';

function fakeNode(tag) {
  const listeners = {};
  const classes = new Set();
  const node = {
    tag, hidden: false, textContent: '', innerHTML: '', value: '', disabled: false, children: [], attributes: {}, onclick: null,
    parentElement: null, focused: 0, style: {},
    classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    appendChild(child) { node.children.push(child); child.parentElement = node; return child; },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    dispatch(type, event = {}) { for (const listener of listeners[type] ?? []) listener(event); },
    remove() {},
    focus() { node.focused++; },
  };
  return node;
}
const fakeDoc = () => ({ createElement: fakeNode, pointerLockElement: null, addEventListener() {}, removeEventListener() {} });

const roster = (heroes = [null, null, null]) => [
  { id: 'p1', name: 'Ann', you: false, host: true, hero: heroes[0] },
  { id: 'p2', name: 'Bo', you: true, host: false, hero: heroes[1] },
  { id: 'p3', name: 'Cy', you: false, host: false, hero: heroes[2] },
];
const status = (extra = {}) => ({ state: 'hero-select', roster: roster(), isHost: false, hero: null, notice: null, ...extra });

test('HeroCard shows the figure, the code name, the look, the weapon and whose hero it is', () => {
  const i18n = new I18n();
  const hero = HEROES[1];
  assert.deepEqual(HeroCard.describe(hero, i18n), { name: 'B', look: '高馬尾、軍綠外套', weapon: '代表武器：突擊步槍', state: '可選' });
  assert.equal(HeroCard.describe(hero, i18n, { state: 'mine' }).state, '你的角色');
  assert.equal(HeroCard.describe(hero, i18n, { state: 'taken', owner: 'Ann#0001' }).state, 'Ann#0001 選了');
  const picked = [];
  const card = new HeroCard(fakeDoc(), hero, HERO_APPEARANCES[1], { i18n, onPick: id => picked.push(id) });
  assert.match(card.portrait.innerHTML, /^<svg /, 'the figure is drawn from the model');
  card.el.onclick();
  assert.deepEqual(picked, ['B']);
  card.show({ hero: 'B', state: 'taken', owner: 'Ann' }, i18n);
  assert.equal(card.el.disabled, true, 'a hero someone else has cannot be pressed');
  assert.equal(card.el.classList.contains('is-taken'), true);
  card.el.dispatch('pointerenter');
  assert.equal(card.el.focused, 0, 'and does not take the focus');
  card.show({ hero: 'B', state: 'mine', owner: 'Bo' }, i18n);
  assert.deepEqual([card.el.disabled, card.el.classList.contains('is-mine'), card.el.attributes['aria-pressed']], [false, true, 'true']);
  i18n.setLocale('en');
  card.retranslate(i18n);
  assert.deepEqual([card.look.textContent, card.weapon.textContent, card.status.textContent],
    ['High ponytail, olive field jacket', 'Signature weapon: Assault rifle', 'Your hero']);
});

test('the line under the cards says choose, who the team waits for, or all set', () => {
  const i18n = new I18n();
  assert.equal(HeroSelectScreen.waiting(roster(), i18n), '選一位角色。');
  assert.equal(HeroSelectScreen.waiting(roster([null, 'A', null]), i18n), '等 Ann、Cy 選角…');
  assert.equal(HeroSelectScreen.waiting(roster(['B', 'A', null]), i18n), '等 Cy 選角…');
  assert.equal(HeroSelectScreen.waiting(roster(['B', 'A', 'C']), i18n), '全員選好，遊戲開始中…');
  i18n.setLocale('en');
  assert.equal(HeroSelectScreen.waiting(roster([null, 'A', null]), i18n), 'Waiting for Ann, Cy to choose…');
});

test('HeroSelectScreen shows while the team chooses and stays up while the game is set up', () => {
  const i18n = new I18n();
  assert.equal(HeroSelectScreen.describe(status({ state: 'team-lobby' }), i18n), null);
  assert.equal(HeroSelectScreen.describe(status({ state: 'playing' }), i18n), null);
  assert.equal(HeroSelectScreen.describe(status(), i18n).title, '選擇角色');
  assert.equal(HeroSelectScreen.describe(status({ state: 'starting', hero: 'A' }), i18n).hint, '全員選好，遊戲開始中…');
  assert.equal(HeroSelectScreen.describe(status({ state: 'starting', hero: null }), i18n), null, 'a server without hero select never shows it');
  assert.equal(TeamRoomScreen.describe(status({ state: 'starting', hero: 'A', teamCode: 'AB2C' }), i18n), null,
    'and the team room does not flash back in');
  assert.notEqual(TeamRoomScreen.describe(status({ state: 'starting', hero: null, teamCode: 'AB2C' }), i18n), null);
});

test('HeroSelectScreen reports clicks, marks the cards and lets only the host hurry the team', () => {
  const i18n = new I18n();
  const screen = new HeroSelectScreen(fakeDoc(), { i18n });
  const calls = [];
  screen.onPick(hero => calls.push('pick ' + hero));
  screen.onForce(() => calls.push('force'));
  screen.onLeave(() => calls.push('leave'));
  screen.sync(status());
  assert.equal(screen.el.hidden, false);
  assert.deepEqual(screen.cards.map(card => card.name.textContent), ['A', 'B', 'C']);
  assert.equal(screen.button.hidden, true, 'a guest has no button to begin');
  assert.equal(screen.forceNote.hidden, true);
  assert.equal(screen.hint.textContent, '選一位角色。');
  assert.equal(screen.hint.classList.contains('is-waiting'), false);
  screen.cards[2].el.onclick();
  screen.leaveButton.onclick();
  assert.deepEqual(calls, ['pick C', 'leave']);

  screen.sync(status({ roster: roster(['A', 'C', null]), hero: 'C', notice: 'hero-taken' }));
  assert.deepEqual(screen.cards.map(card => card.state), ['taken', 'free', 'mine']);
  assert.deepEqual(screen.cards.map(card => card.el.disabled), [true, false, false]);
  assert.equal(screen.cards[0].status.textContent, 'Ann 選了');
  assert.equal(screen.hint.textContent, '等 Cy 選角…');
  assert.equal(screen.hint.classList.contains('is-waiting'), true);
  assert.equal(screen.error.textContent, '這個角色剛被選走了，換一位。');

  screen.sync(status({ isHost: true, roster: roster(['A', null, null]) }));
  assert.equal(screen.button.hidden, false, 'the host can begin without waiting');
  assert.equal(screen.button.textContent, '不等了，直接開始');
  assert.equal(screen.forceNote.hidden, false);
  screen.button.onclick();
  assert.equal(calls.at(-1), 'force');
  screen.sync(status({ isHost: true, roster: roster(['A', 'B', 'C']), hero: 'B' }));
  assert.equal(screen.button.hidden, true, 'nothing to hurry once everyone has chosen');

  screen.sync(status({ state: 'starting', roster: roster(['A', 'B', 'C']), hero: 'B' }));
  assert.equal(screen.el.hidden, false);
  assert.deepEqual(screen.cards.map(card => card.el.disabled), [true, true, true], 'nothing can change while the game is set up');
  i18n.setLocale('en');
  assert.equal(screen.title.textContent, 'CHOOSE YOUR HERO');
  assert.equal(screen.leaveButton.textContent, 'Leave Team');
  screen.sync(status({ state: 'playing' }));
  assert.equal(screen.el.hidden, true);
});
