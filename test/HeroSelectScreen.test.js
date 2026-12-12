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
function fakeDoc() {
  const listeners = {};
  return {
    createElement: fakeNode, pointerLockElement: null, activeElement: null,
    addEventListener(type, listener) { (listeners[type] ??= []).push(listener); },
    removeEventListener(type, listener) { listeners[type] = (listeners[type] ?? []).filter(item => item !== listener); },
    key(key, extra = {}) {
      const event = { key, target: null, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra };
      for (const listener of listeners.keydown ?? []) listener(event);
      return event;
    },
  };
}

const roster = (heroes = [null, null, null]) => [
  { id: 'p1', name: 'Ann', you: false, host: true, hero: heroes[0] },
  { id: 'p2', name: 'Bo', you: true, host: false, hero: heroes[1] },
  { id: 'p3', name: 'Cy', you: false, host: false, hero: heroes[2] },
];
const status = (extra = {}) => ({ state: 'hero-select', roster: roster(), isHost: false, hero: null, notice: null, ...extra });

test('HeroCard is only the picture; whose hero it is shows as the frame colour and in the spoken label', () => {
  const i18n = new I18n();
  const hero = HEROES[1];
  assert.deepEqual(HeroCard.describe(hero, i18n), { name: 'B', state: '可選' });
  assert.equal(HeroCard.describe(hero, i18n, { state: 'mine' }).state, '你的角色');
  assert.equal(HeroCard.describe(hero, i18n, { state: 'taken', owner: 'Ann' }).state, 'Ann 選了');
  const picked = [];
  const looked = [];
  const card = new HeroCard(fakeDoc(), hero, HERO_APPEARANCES[1], { i18n, onPick: id => picked.push(id), onWant: id => looked.push(id) });
  assert.match(card.portrait.innerHTML, /^<img src="assets\/ui\/hero-b\.png"/, 'the portrait uses the hero comic art');
  assert.equal(card.el.children.length, 1, 'no words on the card');
  card.el.dispatch('focus');
  assert.deepEqual(looked, ['B']);
  card.el.onclick();
  assert.deepEqual(picked, ['B']);
  card.show({ hero: 'B', state: 'taken', owner: 'Ann', slot: 3 }, i18n);
  assert.equal(card.el.disabled, true, 'a hero someone else has cannot be pressed');
  assert.deepEqual([card.el.classList.contains('is-taken'), card.el.classList.contains('is-slot-3')], [true, true]);
  card.el.dispatch('pointerenter');
  assert.deepEqual([card.el.focused, looked.length], [0, 1], 'and does not take the focus');
  card.show({ hero: 'B', state: 'mine', owner: 'Bo', slot: 2 }, i18n);
  assert.deepEqual([card.el.disabled, card.el.classList.contains('is-mine'), card.el.attributes['aria-pressed']], [false, true, 'true']);
  assert.deepEqual([card.el.classList.contains('is-slot-2'), card.el.classList.contains('is-slot-3')], [true, false]);
  i18n.setLocale('en');
  card.retranslate(i18n);
  assert.equal(card.el.attributes['aria-label'], 'B Your hero');
});

test('the line under the cards says choose, who the team waits for, or all set', () => {
  const i18n = new I18n();
  assert.equal(HeroSelectScreen.waiting(roster(), i18n), '選一位角色。');
  assert.equal(HeroSelectScreen.waiting(roster([null, 'A', null]), i18n), '等 Ann、Cy 選角…');
  assert.equal(HeroSelectScreen.waiting(roster(['B', 'A', null]), i18n), '等 Cy 選角…');
  assert.equal(HeroSelectScreen.waiting(roster(['B', 'A', 'C']), i18n), '全員選好，馬上開始（再點一次自己的角色可取消）');
  i18n.setLocale('en');
  assert.equal(HeroSelectScreen.waiting(roster([null, 'A', null]), i18n), 'Waiting for Ann, Cy to choose…');
});

test('HeroSelectScreen shows while the team chooses and stays up while the game is set up', () => {
  const i18n = new I18n();
  assert.equal(HeroSelectScreen.describe(status({ state: 'team-lobby' }), i18n), null);
  assert.equal(HeroSelectScreen.describe(status({ state: 'playing' }), i18n), null);
  assert.equal(HeroSelectScreen.describe(status(), i18n).title, '選擇角色');
  assert.equal(HeroSelectScreen.describe(status(), i18n).summary, '每人選一位，不能重複；再點一次可以取消。全員選好就開始。');
  assert.match(HeroSelectScreen.describe(status({ pickSeconds: 60 }), i18n).summary, /最多等 60 秒/, 'the server\'s limit is passed on');
  assert.equal(HeroSelectScreen.describe(status({ state: 'starting', hero: 'A' }), i18n).hint, '全員選好，遊戲開始中…');
  assert.equal(HeroSelectScreen.describe(status({ state: 'starting', hero: null }), i18n), null, 'a server without hero select never shows it');
  assert.equal(TeamRoomScreen.describe(status({ state: 'starting', hero: 'A', teamCode: 'AB2C' }), i18n), null,
    'and the team room does not flash back in');
  assert.notEqual(TeamRoomScreen.describe(status({ state: 'starting', hero: null, teamCode: 'AB2C' }), i18n), null);
});

test('HeroSelectScreen reports clicks, marks the cards and lets only the host hurry the team', () => {
  const i18n = new I18n();
  let clock = 0;
  const screen = new HeroSelectScreen(fakeDoc(), { i18n, now: () => clock });
  const calls = [];
  screen.onPick(hero => calls.push('pick ' + hero));
  screen.onForce(() => calls.push('force'));
  screen.onLeave(() => calls.push('leave'));
  screen.sync(status());
  assert.equal(screen.el.hidden, false);
  assert.deepEqual(screen.cards.map(card => card.hero.id), ['A', 'B', 'C']);
  assert.equal(screen.button.hidden, true, 'a guest has no button to begin');
  assert.equal(screen.forceNote.hidden, true);
  assert.equal(screen.hint.textContent, '選一位角色。');
  assert.equal(screen.hint.classList.contains('is-waiting'), false);
  assert.ok(screen.cards[0].el.focused > 0, 'the focus starts on a hero');
  assert.equal(screen.button.focused, 0, 'never on the button that begins without waiting');
  screen.cards[0].el.onclick();
  assert.deepEqual(calls, [], 'a press in the instant the screen appears is the press that opened it, not a choice');
  clock = 500;
  screen.cards[2].el.onclick();
  screen.leaveButton.onclick();
  assert.deepEqual(calls, ['pick C', 'leave']);

  screen.sync(status({ roster: roster(['A', 'C', null]), hero: 'C', notice: 'hero-taken' }));
  assert.deepEqual(screen.cards.map(card => card.state), ['taken', 'free', 'mine']);
  assert.deepEqual(screen.cards.map(card => card.el.disabled), [true, false, false]);
  assert.equal(screen.cards[0].el.attributes['aria-label'], 'A Ann 選了');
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

test('the host\'s second Enter lands on a hero, and the focus leaves a card that was just taken', () => {
  const doc = fakeDoc();
  const screen = new HeroSelectScreen(doc, { i18n: new I18n() });
  let forced = 0;
  screen.onForce(() => { forced++; });
  screen.sync(status({ isHost: true }));
  assert.equal(screen.button.hidden, false);
  assert.equal(screen.button.focused, 0);
  assert.ok(screen.cards[0].el.focused > 0);
  assert.equal(forced, 0);

  // Someone takes the card the player has the focus on.
  doc.activeElement = screen.cards[0].el;
  const before = screen.cards[1].el.focused;
  screen.sync(status({ isHost: true, roster: roster(['A', null, null]) }));
  assert.equal(screen.cards[0].el.disabled, true);
  assert.equal(screen.cards[1].el.focused, before + 1, 'the focus moves on to a hero that is still free');
  // A change elsewhere leaves the focus where the player put it.
  doc.activeElement = screen.cards[2].el;
  screen.sync(status({ isHost: true, roster: roster(['A', null, 'B']) }));
  assert.equal(screen.cards[1].el.focused, before + 1);
  assert.equal(screen.button.focused, 0);
  screen.dispose();
});

test('name tags slide over the cards, and pressing your own hero gives it back', () => {
  let clock = 0;
  const screen = new HeroSelectScreen(fakeDoc(), { i18n: new I18n(), now: () => clock });
  const calls = [];
  screen.onPick(hero => calls.push('pick ' + hero));
  screen.onUnpick(() => calls.push('unpick'));
  screen.onWant(hero => calls.push('want ' + hero));
  screen.sync(status());
  assert.deepEqual(calls, [], 'the screen focusing a card is not the player looking at it');
  screen.cards[2].el.dispatch('pointerenter');
  screen.cards[2].el.dispatch('focus');
  assert.deepEqual(calls, ['want C'], 'said once');

  const looking = roster();
  looking[0].want = 'C';
  looking[1].want = 'C';
  screen.sync(status({ roster: looking }));
  const ann = screen.cursors.tags.get('p1');
  const bo = screen.cursors.tags.get('p2');
  assert.deepEqual([ann.textContent, bo.textContent], ['Ann', 'Bo']);
  assert.notEqual(ann.style.left, bo.style.left, 'side by side');
  assert.deepEqual([ann.style.left, bo.style.left].map(left => left.split(' + ')[1]), ['-2.9em)', '2.9em)'], 'centred over the card');
  assert.match(ann.className, /is-slot-1/);
  assert.doesNotMatch(bo.className, /is-locked/);

  clock = 1000;
  screen.cards[0].el.onclick();
  screen.sync(status({ roster: roster([null, 'A', null]), hero: 'A' }));
  assert.equal(screen.cursors.tags.get('p2'), bo, 'the same tag moves, so it can slide');
  assert.match(bo.className, /is-locked/);
  assert.equal(screen.cursors.tags.has('p1'), false, 'a tag with nowhere to point is gone');
  screen.cards[1].el.dispatch('focus');
  screen.cards[0].el.onclick();
  assert.equal(calls.at(-1), 'pick A', 'the second half of a double click does not give it back');
  clock = 2000;
  screen.cards[0].el.onclick();
  assert.equal(calls.at(-1), 'unpick');
  screen.dispose();
});
