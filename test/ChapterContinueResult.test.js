import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { VictoryScreen } from '../web/js/ui/hud/VictoryScreen.js';
import { GameClearScreen } from '../web/js/ui/hud/GameClearScreen.js';
import { StatusLine } from '../web/js/ui/hud/StatusLine.js';
import { ContinueGuard } from '../web/js/ui/hud/ContinueGuard.js';
import { SurvivalHud } from '../web/js/ui/hud/SurvivalHud.js';
import { I18n } from '../web/js/i18n/I18n.js';

// G84: a win that leads on to the next chapter shows no result screen; its cutscene plays straight away.

function fakeNode() {
  const node = {
    hidden: false, textContent: '', innerHTML: '', className: '', children: [], attributes: {},
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(child) { node.children.push(child); return child; },
    insertBefore(child) { node.children.push(child); return child; },
    remove() {},
    focus() {},
    setAttribute(name, value) { node.attributes[name] = value; },
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
  };
  return node;
}

function session(state) {
  const player = { id: 'me', position: { x: 0, y: 0, z: 0 }, controller: { yaw: 0 },
    damageable: { health: 100, maxHealth: 100 }, weapons: { current: null } };
  return { state, wave: 1, kills: 9, canRestart: state === 'victory', canMove: state === 'playing',
    context: { time: 0, enemies: [], players: [player] } };
}

test('PlayerStatus.continues is true only for a victory that leads on, and false by default', () => {
  assert.equal(new PlayerStatus().read(session('victory'), 'me').continues, false, 'nothing injected: every win has its result');
  let leads = true;
  const status = new PlayerStatus({ leadsOn: () => leads });
  assert.equal(status.read(session('playing'), 'me').continues, false, 'still playing: nothing to skip yet');
  assert.equal(status.read(session('game-over'), 'me').continues, false, 'a lost run keeps its result screen');
  assert.equal(status.read(session('victory'), 'me').continues, true);
  leads = false;
  assert.equal(status.read(session('victory'), 'me').continues, false, 'the last chapter or a level outside the story');
});

test('the victory screen and the restart line stay away from a win that leads on', () => {
  const en = new I18n({ locale: 'en' });
  const won = Object.freeze({ state: 'victory', wave: 1, kills: 9, canRestart: true, finale: false, continues: false });
  assert.equal(VictoryScreen.describe(won, en).title, 'VICTORY', 'no next chapter: the victory screen as before');
  assert.equal(VictoryScreen.describe({ ...won, continues: true }, en), null);
  assert.equal(GameClearScreen.describe({ ...won, continues: true }, en), null);
  assert.notEqual(StatusLine.describe(won, en), '');
  assert.equal(StatusLine.describe({ ...won, continues: true }, en), '', 'no "click to restart" under the cutscene');
});

test('ContinueGuard draws nothing and blocks the start layer only while the win leads on', () => {
  const guard = new ContinueGuard({ createElement: fakeNode });
  assert.equal(guard.el.hidden, true);
  assert.equal(guard.blocksStart, false);
  guard.sync({ continues: true });
  assert.equal(guard.blocksStart, true);
  guard.sync({ continues: false });
  assert.equal(guard.blocksStart, false);
  guard.sync({}); // online status has no such field
  assert.equal(guard.blocksStart, false);
});

function hud(leadsOn) {
  const elements = { '#start': fakeNode(), '#error': fakeNode(), '#info': fakeNode() };
  const doc = { createElement: fakeNode, head: fakeNode(), addEventListener() {}, removeEventListener() {} };
  const root = { querySelector: selector => elements[selector], ownerDocument: doc, appendChild() {} };
  const built = SurvivalHud.standard(root, new EventBus(), 'me', leadsOn ? { leadsOn } : {});
  return { start: elements['#start'], hud: built, victory: built.widgets.find(widget => widget instanceof VictoryScreen) };
}

test('SurvivalHud: a win that leads on shows no screen and no start layer; otherwise the victory screen as before', () => {
  const on = hud(() => true);
  on.hud.updateGame(0, session('victory'));
  on.hud.setStartVisible(true); // the mouse is let go after the win
  assert.equal(on.victory.el.hidden, true);
  assert.equal(on.start.hidden, true, 'no "click to start" before the cutscene');
  on.hud.dispose();

  const off = hud(null);
  off.hud.updateGame(0, session('victory'));
  off.hud.setStartVisible(true);
  assert.equal(off.victory.el.hidden, false);
  assert.equal(off.start.hidden, true);
  off.hud.dispose();
});
