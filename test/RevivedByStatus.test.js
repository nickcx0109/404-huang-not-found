import test from 'node:test';
import assert from 'node:assert/strict';
import { CombatPlayer } from '../web/js/player/CombatPlayer.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { GameContext } from '../web/js/game/GameContext.js';
import { GameSession } from '../web/js/game/GameSession.js';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { SnapshotWriter } from '../server/game/SnapshotWriter.js';
import { en } from '../web/js/i18n/locales/en.js';
import { zhTW as zh } from '../web/js/i18n/locales/zh-TW.js';

function fixture() {
  const events = new EventBus();
  const ctx = new GameContext({ events });
  const a = new CombatPlayer('a', { x: 0, z: 0 }, events);
  const b = new CombatPlayer('b', { x: 1, z: 0 }, events);
  const c = new CombatPlayer('c', { x: 0, z: 1 }, events);
  a.name = 'Ann'; b.name = 'Bo'; c.name = 'Cy';
  ctx.players.push(a, b, c);
  const session = new GameSession(ctx, { factory: { dispose() {} }, director: {
    remaining: 1, start() {}, update() {}, nextSpawn() { return false; }
  }});
  session.start(); session.update(0);
  return { a, b, c, session, revive: session.revives };
}
const down = player => player.damageable.takeDamage(new DamageInfo({ sourceId: 'test', targetId: player.id, amount: 1000 }));

test('revivedBy names the rescuer and the fraction; null when nobody is reviving', () => {
  const { a, b, revive } = fixture(); down(b);
  assert.equal(revive.revivedBy(b), null);
  revive.hold(a.id, true); revive.update(1.5);
  assert.deepEqual(revive.revivedBy(b), { text: 'Ann IS REVIVING YOU', name: 'Ann', fraction: 0.5 });
  assert.equal(revive.revivedBy(a), null, 'the rescuer is not being revived');
  revive.hold(a.id, false);
  assert.equal(revive.revivedBy(b), null, 'letting go clears it');
});

test('with two rescuers the one furthest along is shown', () => {
  const { a, b, c, revive } = fixture(); down(b);
  revive.hold(a.id, true); revive.update(1);
  revive.hold(c.id, true); revive.update(0.5);
  assert.equal(revive.revivedBy(b).name, 'Ann');
  assert.equal(revive.revivedBy(b).fraction, 0.5);
});

test('the downed player status shows the same bar with who is reviving them', () => {
  const { a, b, session, revive } = fixture(); down(b);
  revive.hold(a.id, true); revive.update(1.5);
  const status = new PlayerStatus().read(session, b.id);
  assert.equal(status.actionKey, 'action.revivedBy');
  assert.equal(status.actionName, 'ANN');
  assert.equal(status.actionProgress, 0.5);
  assert.ok(status.action);
  const rescuer = new PlayerStatus().read(session, a.id);
  assert.equal(rescuer.actionKey, 'action.revive', 'the rescuer still sees their own line');
  revive.hold(a.id, false);
  assert.equal(new PlayerStatus().read(session, b.id).action, null, 'the bar goes away when the rescue stops');
});

test('online the downed player gets the same action in the snapshot', () => {
  const { a, b, session, revive } = fixture(); down(b);
  revive.hold(a.id, true); revive.update(1.5);
  const sent = new SnapshotWriter().frame(session, { tick: 1, time: 0 }).players.find(p => p.id === 'b');
  assert.equal(sent.action.key, 'action.revivedBy');
  assert.equal(sent.action.name, 'ANN');
  assert.equal(sent.action.fraction, 0.5);
});

test('both languages have the line', () => {
  assert.equal(en['action.revivedBy'], '{name} IS REVIVING YOU');
  assert.equal(zh['action.revivedBy'], '{name} 正在救你');
});
