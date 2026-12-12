import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { SurvivalHud } from '../web/js/ui/hud/SurvivalHud.js';
import { StatusLine } from '../web/js/ui/hud/StatusLine.js';
import { I18n } from '../web/js/i18n/I18n.js';

// Just enough of the DOM for the HUD: nodes remember what was set on them.
function fakeNode() {
  const classes = new Set();
  const node = {
    hidden: false, textContent: '', innerHTML: '', children: [], attributes: {}, removed: false,
    style: { values: {}, setProperty(name, value) { this.values[name] = value; } },
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
      toggle: (name, force) => { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); },
    },
    appendChild(child) { node.children.push(child); return child; },
    remove() { node.removed = true; },
    setAttribute(name, value) { node.attributes[name] = value; },
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
  };
  return node;
}

function setup(i18n) {
  const elements = { '#start': fakeNode(), '#error': fakeNode(), '#info': fakeNode() };
  const doc = { createElement: fakeNode, head: fakeNode() };
  const root = { querySelector: selector => elements[selector], ownerDocument: doc, appendChild() {} };
  const events = new EventBus();
  const weapon = { ammo: 12, magazine: 12, reserve: 60, reloading: false };
  const player = { id: 'me', position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
    damageable: { health: 100, maxHealth: 100 }, weapons: { current: weapon } };
  const session = { state: 'playing', wave: 2, canMove: true,
    context: { time: 0, enemies: [{ id: 'z1', position: { x: 4, y: 0, z: 0 } }], players: [player] } };
  const hud = SurvivalHud.standard(root, events, 'me', { i18n });
  const [damage, health, ammo, line, crosshair, prompt, card, team, stamina] = hud.widgets;
  return { elements, doc, events, weapon, player, session, hud, damage, health, ammo, line, crosshair, prompt, card, team, stamina };
}

test('SurvivalHud updates an existing action and event card with the injected language', () => {
  const i18n = new I18n();
  const { events, player, session, hud, prompt, card } = setup(i18n);
  player.weapons.current.progress = () => ({ targetId: player.id, fraction: 0.25 });
  events.emit(EVENTS.WAVE_CLEARED, { wave: 1 });
  hud.updateGame(0, session);
  assert.equal(prompt.text.textContent, '自我治療');
  assert.equal(card.text.textContent, '屍潮已清除');
  i18n.setLocale('en');
  assert.equal(prompt.text.textContent, 'HEALING YOURSELF');
  assert.equal(card.text.textContent, 'CLEAR');
  hud.dispose();
});

test('SurvivalHud keeps the viewer error display and draws health, ammunition and the status line', () => {
  const { elements, doc, session, hud, health, ammo, line } = setup();
  hud.updateGame(0, session);
  assert.equal(health.number.textContent, '100');
  assert.equal(ammo.magazine.textContent, '12');
  assert.equal(ammo.reserve.textContent, '60');
  assert.equal(ammo.rounds.length, 12);
  assert.equal(line.el.textContent, '', 'the zombie count is not shown');
  assert.equal(doc.head.children.length, 3, 'fonts, hud.css and menu.css are added with the HUD, not by index.html');

  hud.showError('failure', ['detail']);
  assert.equal(elements['#start'].hidden, true);
  assert.equal(elements['#error'].textContent, 'failure\ndetail');
  hud.dispose();
});

test('HealthWidget reacts to the damage event of its own player only', () => {
  const { events, player, session, hud, health } = setup();
  hud.updateGame(0, session);
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: { id: 'zombie-1' }, info: { sourceId: 'me' }, amount: 34, health: 10 });
  assert.equal(health.number.textContent, '100');

  player.damageable.health = 66;
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: player, info: { sourceId: 'z1' }, amount: 34, health: 66 });
  assert.equal(health.number.textContent, '66');
  assert.equal(health.fill.style.transform, 'scaleX(0.6600)');
  assert.equal(health.el.classList.contains('is-hit'), true);
  assert.equal(health.el.classList.contains('is-low'), false);
  hud.updateGame(0.3, session);
  assert.equal(health.el.classList.contains('is-hit'), false, 'the hit flash ends by itself');

  player.damageable.health = 20;
  hud.updateGame(0, session);
  assert.equal(health.el.classList.contains('is-low'), true);
  hud.dispose();
});

test('AmmoWidget darkens spent rounds and shows the right notice', () => {
  const { weapon, session, hud, ammo } = setup();
  hud.updateGame(0, session);
  const spent = () => ammo.rounds.filter(round => round.classList.contains('is-spent')).length;
  assert.equal(spent(), 0);

  weapon.ammo = 9;
  hud.updateGame(0, session);
  assert.equal(spent(), 3);
  assert.equal(ammo.rounds[0].classList.contains('is-spent'), true, 'rounds are used up from the left');
  assert.equal(ammo.rounds[11].classList.contains('is-spent'), false);
  assert.equal(ammo.notice.classList.contains('is-on'), false);

  weapon.ammo = 0;
  hud.updateGame(0, session);
  assert.equal(spent(), 12);
  assert.equal(ammo.notice.textContent, 'R　換彈');
  assert.equal(ammo.notice.classList.contains('is-urgent'), true);

  weapon.reloading = true;
  hud.updateGame(0, session);
  assert.equal(ammo.notice.textContent, '換彈中');
  assert.equal(ammo.notice.classList.contains('is-urgent'), false);

  weapon.reloading = false;
  weapon.ammo = 12;
  weapon.reserve = 48;
  hud.updateGame(0, session);
  assert.equal(spent(), 0);
  assert.equal(ammo.notice.classList.contains('is-on'), false);

  weapon.magazine = 30;
  weapon.ammo = 30;
  hud.updateGame(0, session);
  assert.equal(ammo.rounds.length, 30, 'another weapon rebuilds the row');
  hud.dispose();
});

test('widgets sink back after a while unless something is wrong', () => {
  const { weapon, session, hud, health, ammo } = setup();
  hud.updateGame(0, session);
  assert.equal(health.el.classList.contains('is-awake'), true);
  for (let step = 0; step < 100; step++) hud.updateGame(0.05, session);
  assert.equal(health.el.classList.contains('is-awake'), false);
  assert.equal(ammo.el.classList.contains('is-awake'), false);

  weapon.ammo = 2;
  for (let step = 0; step < 200; step++) hud.updateGame(0.05, session);
  assert.equal(ammo.el.classList.contains('is-awake'), true, 'low ammunition stays visible');
  assert.equal(health.el.classList.contains('is-awake'), false);
  hud.dispose();
});

test('the stamina bar shows while sprinting, flashes and dims when run dry, and fades when full', () => {
  const { player, session, hud, stamina } = setup();
  const live = { ratio: 1, exhausted: false };
  player.controller = { yaw: 0, stamina: live, sprinting: false };
  const frames = seconds => { for (let t = 0; t < seconds; t += 0.05) hud.updateGame(0.05, session); };
  const awake = () => stamina.el.classList.contains('is-awake');
  frames(2);
  assert.equal(awake(), false, 'full and resting: not drawn');

  player.controller.sprinting = true;
  live.ratio = 0.7;
  frames(0.1);
  assert.equal(awake(), true);
  assert.equal(stamina.fill.style.transform, 'scaleX(0.700)');
  assert.equal(stamina.el.classList.contains('is-low'), false);

  live.ratio = 0.1;
  frames(0.1);
  assert.equal(stamina.el.classList.contains('is-low'), true);
  assert.equal(stamina.el.classList.contains('is-locked'), false);

  live.ratio = 0;
  live.exhausted = true;
  frames(0.1);
  assert.equal(stamina.el.classList.contains('is-locked'), true);
  assert.equal(stamina.el.classList.contains('is-exhausted'), true, 'flash when it ran dry');
  frames(1);
  assert.equal(stamina.el.classList.contains('is-exhausted'), false);
  assert.equal(awake(), true, 'stays while out of breath');

  player.controller.sprinting = false;
  live.ratio = 1;
  live.exhausted = false;
  frames(2);
  assert.equal(stamina.el.classList.contains('is-locked'), false);
  assert.equal(awake(), false, 'full again: fades away');
  hud.dispose();
});

test('SurvivalHud.dispose removes its nodes and stops listening', () => {
  const { doc, events, session, hud, health } = setup();
  hud.updateGame(0, session);
  hud.dispose();
  assert.equal(events.emit(EVENTS.ENTITY_DAMAGED, { entity: { id: 'me' }, health: 1 }), 0);
  assert.equal(events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'me' }), 0);
  assert.equal(health.el.removed, true);
  assert.equal(hud.layer.removed, true);
  assert.equal(doc.head.children.every(node => node.removed), true);
});

test('StatusLine describes every game state in one line', () => {
  const base = { wave: 3, enemies: 4, breakSeconds: 6 };
  assert.equal(StatusLine.describe({ ...base, state: 'lobby' }), '點一下開始');
  assert.equal(StatusLine.describe({ ...base, state: 'playing' }), '', 'no zombie count while playing');
  assert.equal(StatusLine.describe({ ...base, state: 'playing', statusLine: 'status.findCar' }), '找到裝甲車');
  assert.equal(StatusLine.describe({ ...base, state: 'wave-break' }), '下一波倒數 6 秒');
  assert.equal(StatusLine.describe({ ...base, state: 'game-over', canRestart: true }), '點擊重新開始或按 Enter');
  assert.equal(StatusLine.describe({ ...base, state: 'victory', canRestart: true }), '點擊重新開始或按 Enter');
});

test('registered screens hide the pause prompt, preserve pointer-lock start and emit restart commands', () => {
  const { events, elements, session, hud } = setup();
  const [lobby, gameOver, victory, gameClear] = hud.widgets.slice(-5, -1);
  let locks = 0;
  let starts = 0;
  let restarts = 0;
  const offStart = events.on(EVENTS.START_REQUESTED, () => starts++);
  const offRestart = events.on(EVENTS.RESTART_REQUESTED, () => restarts++);
  hud.onStartClick(() => locks++);
  session.state = 'lobby';
  session.kills = 0;
  hud.updateGame(0, session);
  hud.setStartVisible(true);
  assert.equal(elements['#start'].hidden, true);
  assert.equal(lobby.el.hidden, false);
  assert.equal(gameOver.el.hidden, true);
  lobby.button.onclick();
  assert.equal(locks, 1);
  assert.equal(starts, 0, 'the start button requests pointer lock, not START_REQUESTED');
  session.state = 'playing';
  hud.updateGame(0, session);
  hud.setStartVisible(true);
  assert.equal(elements['#start'].hidden, false, 'the original pause/resume prompt still works');
  for (const [state, screen] of [['game-over', gameOver], ['victory', victory]]) {
    session.state = state;
    session.canRestart = true;
    session.kills = 23;
    hud.updateGame(0, session);
    hud.setStartVisible(true);
    assert.equal(elements['#start'].hidden, true);
    assert.equal(lobby.el.hidden, true);
    assert.equal(screen.el.hidden, false);
    assert.equal(screen.summary.textContent, '撐到第 2 波／擊殺 23');
    assert.equal(gameClear.el.hidden, true, 'an ordinary end is not the game cleared');
    screen.button.onclick();
  }
  assert.equal(restarts, 2);
  // The victory that finishes the story shows 全破 instead of 勝利.
  session.objective = { goal: 'KILL', finale: true };
  hud.updateGame(0, session);
  assert.equal(victory.el.hidden, true);
  assert.equal(gameClear.el.hidden, false);
  assert.equal(gameClear.title.textContent, '全破');
  assert.equal(gameClear.summary.textContent, '擊殺 23');
  gameClear.button.onclick();
  assert.equal(restarts, 3);
  offStart();
  offRestart();
  hud.dispose();
  assert.equal(lobby.button.onclick, null);
  assert.equal(gameOver.button.onclick, null);
  assert.equal(victory.button.onclick, null);
});

test('CrosshairWidget kicks on a shot, marks hits and keeps a kill mark over a later hit', () => {
  const { events, session, hud, crosshair } = setup();
  hud.updateGame(0, session);
  const has = name => crosshair.el.classList.contains(name);
  assert.equal(has('is-off'), false);

  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'someone-else', hit: { targetId: 'z1' } });
  hud.updateGame(0, session);
  assert.equal(has('is-firing'), false);
  assert.equal(has('is-hit'), false);

  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'me', hit: null });
  hud.updateGame(0, session);
  assert.equal(has('is-firing'), true);
  assert.equal(has('is-hit'), false, 'a miss shows no mark');

  events.emit(EVENTS.ENTITY_DIED, { entity: { id: 'z1' }, info: { sourceId: 'me' } });
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'me', hit: { targetId: 'z1' } });
  hud.updateGame(0, session);
  assert.equal(has('is-hit'), true);
  assert.equal(has('is-kill'), true);

  for (let step = 0; step < 12; step++) hud.updateGame(0.05, session);
  assert.equal(has('is-hit'), false);
  assert.equal(has('is-kill'), false);
  assert.equal(has('is-firing'), false);

  session.canMove = false;
  hud.updateGame(0, session);
  assert.equal(has('is-off'), true);
  hud.dispose();
});

test('DamageOverlay lights the half of the screen a hit came from, fades, and marks low health', () => {
  const { events, player, session, hud, damage } = setup();
  const opacity = name => Number(damage.side(name).el.style.opacity ?? 0);
  hud.updateGame(0, session);
  for (const side of damage.sides) assert.equal(side.el.style.opacity, undefined, 'nothing is drawn before the first hit');

  // z1 stands at x = 4 while the player looks toward -Z: the hit comes from the right.
  player.damageable.health = 94;
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: player, info: { sourceId: 'z1' }, amount: 6, health: 94 });
  hud.updateGame(0, session);
  const first = opacity('right');
  assert.ok(first >= 0.85 && first <= 1, 'a small hit is bright: ' + first);
  assert.deepEqual(['front', 'back', 'left'].map(opacity), [0, 0, 0]);

  hud.updateGame(0.05, session);
  hud.updateGame(0.05, session);
  assert.ok(opacity('right') < first, 'it fades');
  for (let step = 0; step < 12; step++) hud.updateGame(0.05, session);
  assert.equal(opacity('right'), 0, 'gone within about half a second');

  // Zombies on both sides at once light both halves.
  session.context.enemies.push({ id: 'z2', position: { x: -4, y: 0, z: 0 } });
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: player, info: { sourceId: 'z1' }, amount: 6, health: 88 });
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: player, info: { sourceId: 'z2' }, amount: 6, health: 82 });
  hud.updateGame(0, session);
  assert.ok(opacity('right') > 0.85 && opacity('left') > 0.85);
  assert.equal(opacity('front'), 0);
  for (let step = 0; step < 14; step++) hud.updateGame(0.05, session);

  // Another player's hit draws nothing.
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: { id: 'mate' }, info: { sourceId: 'z1' }, amount: 6, health: 50 });
  hud.updateGame(0, session);
  assert.equal(opacity('right'), 0);

  // An attacker the HUD cannot find comes from below.
  player.damageable.health = 20;
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: player, info: { sourceId: 'gone' }, amount: 60, health: 20 });
  hud.updateGame(0, session);
  assert.equal(opacity('back'), 1);
  assert.deepEqual(['front', 'right', 'left'].map(opacity), [0, 0, 0]);
  assert.equal(damage.el.classList.contains('is-low'), true);
  assert.equal(damage.el.classList.contains('is-dead'), false);

  player.damageable.health = 0;
  hud.updateGame(0, session);
  assert.equal(damage.el.classList.contains('is-low'), false);
  assert.equal(damage.el.classList.contains('is-dead'), true);
  hud.dispose();
});

test('friendly damage lights the side the teammate attacked from', () => {
  const { events, player, session, hud, damage } = setup();
  session.context.players.push({ id: 'mate', position: { x: -4, z: 0 },
    damageable: { health: 100, maxHealth: 100 } });
  player.damageable.health = 70;
  events.emit(EVENTS.ENTITY_DAMAGED, { entity: player, info: { sourceId: 'mate' }, amount: 30, health: 70 });
  hud.updateGame(0, session);
  assert.equal(Number(damage.side('left').el.style.opacity), 1);
  assert.equal(damage.side('back').el.style.opacity, undefined);
  hud.dispose();
});

test('PromptWidget shows, updates and hides a prompt sent as an event', () => {
  const { events, hud, prompt } = setup();
  const has = name => prompt.el.classList.contains(name);
  assert.equal(has('is-on'), false);

  events.emit(EVENTS.PROMPT_CHANGED, { id: 'door', text: 'HOLD E   CLEAR THE WAY', progress: 0 });
  assert.equal(has('is-on'), true);
  assert.equal(has('has-line'), true);
  assert.equal(prompt.text.textContent, 'HOLD E   CLEAR THE WAY');
  assert.equal(prompt.fill.style.transform, 'scaleX(0.0000)');

  events.emit(EVENTS.PROMPT_CHANGED, { id: 'door', text: 'HOLD E   CLEAR THE WAY', progress: 1.4 });
  assert.equal(prompt.fill.style.transform, 'scaleX(1.0000)', 'progress stays inside the line');

  events.emit(EVENTS.PROMPT_CHANGED, { id: 'ammo-crate', text: null });
  assert.equal(has('is-on'), true, 'somebody else cannot hide it');
  events.emit(EVENTS.PROMPT_CHANGED, { id: 'door', text: null });
  assert.equal(has('is-on'), false);

  events.emit(EVENTS.PROMPT_CHANGED, { id: 'ammo-crate', text: 'E   REFILL AMMO' });
  assert.equal(has('is-on'), true);
  assert.equal(has('has-line'), false, 'no progress, no line');
  hud.dispose();
});

test('EventCard announces cleared waves one after another, says nothing when a wave starts and keeps the game-over card up', () => {
  const { events, session, hud, card } = setup();
  const has = name => card.el.classList.contains(name);
  hud.updateGame(0, session);
  assert.equal(has('is-on'), false);

  events.emit(EVENTS.WAVE_STARTED, { wave: 3, count: 4 });
  hud.updateGame(0, session);
  assert.equal(has('is-on'), false, 'a starting wave is not announced');

  events.emit(EVENTS.WAVE_CLEARED, { wave: 3 });
  events.emit(EVENTS.ANNOUNCED, { text: 'FUEL FULL' });
  hud.updateGame(0, session);
  assert.equal(card.text.textContent, '屍潮已清除');
  assert.equal(has('is-on'), true);

  for (let step = 0; step < 42; step++) hud.updateGame(0.05, session);
  assert.equal(has('is-on'), false);
  assert.equal(has('is-fading'), true, 'after two seconds it fades');
  assert.equal(card.text.textContent, '屍潮已清除', 'the words stay while fading');

  for (let step = 0; step < 20; step++) hud.updateGame(0.05, session);
  assert.equal(card.text.textContent, 'FUEL FULL', 'the next card takes its turn');
  assert.equal(has('is-on'), true);

  events.emit(EVENTS.GAME_OVER, { wave: 3, kills: 9 });
  hud.updateGame(0, session);
  assert.equal(card.text.textContent, '你已死亡');
  for (let step = 0; step < 200; step++) hud.updateGame(0.05, session);
  assert.equal(has('is-on'), true, 'game over does not fade');
  hud.dispose();
});

test('TeamWidget lists the other players, marks low health and shows who is down', () => {
  const { session, hud, team } = setup();
  hud.updateGame(0, session);
  assert.equal(team.rows.length, 0, 'alone: nothing to show');

  const mate = { id: 'p2', name: 'Mako', position: { x: 0, y: 0, z: 0 }, damageable: { health: 100, maxHealth: 100 }, weapons: { current: null } };
  session.context.players.push(mate);
  hud.updateGame(0, session);
  assert.equal(team.rows.length, 1);
  const row = team.rows[0];
  assert.equal(row.name.textContent, 'MAKO');
  assert.equal(row.avatar.textContent, 'MA');
  assert.equal(row.icon.hidden, true);
  mate.weapons.weapons = [{ slot: 'healing', count: 1 }];
  hud.updateGame(0, session);
  assert.equal(row.icon.hidden, false);
  mate.weapons.weapons[0].count = 0;
  hud.updateGame(0, session);
  assert.equal(row.icon.hidden, true);
  assert.equal(row.fill.style.transform, 'scaleX(1.0000)');
  for (let step = 0; step < 100; step++) hud.updateGame(0.05, session);
  assert.equal(team.el.classList.contains('is-awake'), false);

  mate.damageable.health = 25;
  hud.updateGame(0, session);
  assert.equal(team.rows[0], row, 'the row is kept, not rebuilt');
  assert.equal(row.fill.style.transform, 'scaleX(0.2500)');
  assert.equal(row.el.classList.contains('is-low'), true);
  assert.equal(row.el.classList.contains('is-down'), false);

  mate.downed = true;
  mate.damageable.health = 0;
  for (let step = 0; step < 200; step++) hud.updateGame(0.05, session);
  assert.equal(row.el.classList.contains('is-down'), true);
  assert.equal(team.el.classList.contains('is-awake'), true, 'a downed teammate stays visible');

  session.context.players.pop();
  hud.updateGame(0, session);
  assert.equal(team.rows.length, 0);
  assert.equal(row.el.removed, true);
  hud.dispose();
});

test('InventoryWidget lists every slot, marks the one in hand and shows stack counts', async () => {
  const { InventoryWidget } = await import('../web/js/ui/hud/InventoryWidget.js');
  const doc = { createElement: fakeNode };
  const widget = new InventoryWidget(doc);
  const status = { slots: [{ id: null, count: null }, { id: 'pistol', count: null }, { id: 'bat', count: null }], selected: 1 };
  widget.sync(status);
  assert.equal(widget.rows.length, 3);
  assert.equal(widget.rows[0].el.classList.contains('is-empty'), true);
  assert.equal(widget.rows[1].icon.classList.contains('hud-inventory__icon--pistol'), true);
  assert.equal(widget.rows[1].el.classList.contains('is-selected'), true);
  assert.equal(widget.attention.awake, true);

  status.slots[0] = { id: 'rifle', count: null };
  status.slots[2] = { id: 'bandage', count: 2 };
  status.selected = 0;
  widget.sync(status);
  assert.equal(widget.rows[0].el.classList.contains('is-empty'), false);
  assert.equal(widget.rows[0].el.classList.contains('is-selected'), true);
  assert.equal(widget.rows[1].el.classList.contains('is-selected'), false);
  assert.equal(widget.rows[2].icon.classList.contains('hud-inventory__icon--bat'), false, 'the old icon is taken off');
  assert.equal(widget.rows[2].icon.textContent, 'BANDAGE', 'no mask yet: the name is printed');
  assert.equal(widget.rows[2].amount.textContent, '\u00d72');

  status.slots[2] = { id: 'chainsaw', count: null, charge: 73 };
  widget.sync(status);
  assert.equal(widget.rows[2].amount.textContent, '73%', 'a battery shows how much is left');
});

test('resumeLayerShown is true for the plain start prompt and for a widget that offers a resume', () => {
  const { elements, hud } = setup(new I18n());
  elements['#start'].hidden = true;
  assert.equal(hud.resumeLayerShown, false);
  elements['#start'].hidden = false;
  assert.equal(hud.resumeLayerShown, true, 'the plain prompt counts');
  elements['#start'].hidden = true;
  const pause = { offersResume: true, mount() { return this; }, bind() {}, dispose() {} };
  hud.widgets.push(pause);
  assert.equal(hud.resumeLayerShown, true, 'the pause screen counts although #start stays hidden behind it');
  pause.offersResume = false;
  assert.equal(hud.resumeLayerShown, false);
});
