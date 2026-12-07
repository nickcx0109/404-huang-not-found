import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { ReviveFirstPrompt } from '../web/js/game/ReviveFirstPrompt.js';
import { createSession } from '../web/js/game/createSession.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';

const level = levelFileLoader()('ch2');
const spawn = level.spawns.players[0];

function rig(t, mates = 1) {
  const events = new EventBus();
  const players = [{ id: 'me', controller: { x: spawn.x, y: 0, z: spawn.z, yaw: 0 } }];
  for (let i = 0; i < mates; i++) players.push({ id: 'm' + i, controller: { x: level.spawns.players[i + 1].x, y: 0, z: level.spawns.players[i + 1].z, yaw: 0 } });
  const session = createSession(level, { players, events, rng: () => 0.5 });
  t.after(() => session.dispose());
  session.start();
  session.update(0.01);
  const shown = [];
  events.on(EVENTS.PROMPT_CHANGED, detail => shown.push(detail));
  const prompt = new ReviveFirstPrompt(events);
  const down = id => session.playerById(id).damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'x', targetId: id }));
  return { session, prompt, shown, down, events };
}

test('standing in an exit while an AI is down says to revive them first', t => {
  const { session, prompt, shown, down } = rig(t);
  prompt.update(0.1, session, { waitingExit: true });
  assert.deepEqual(shown, [], 'nobody is down: nothing');
  down('m0');
  prompt.update(0.1, session, { waitingExit: false });
  assert.deepEqual(shown, [], 'not standing in an exit: nothing');
  prompt.update(0.1, session, { waitingExit: true });
  prompt.update(0.1, session, { waitingExit: true });
  assert.deepEqual(shown, [{ id: 'revive-first', key: 'prompt.reviveFirst' }], 'shown once');
  prompt.update(0.1, session, { waitingExit: false });
  assert.deepEqual(shown.at(-1), { id: 'revive-first', text: null }, 'it goes when they step out');
  assert.equal(shown.length, 2);
});

test('the line goes when the teammate is stood up', t => {
  const { session, prompt, shown, down } = rig(t);
  down('m0');
  prompt.update(0.1, session, { waitingExit: true });
  const mate = session.playerById('m0');
  const me = session.playerById('me');
  me.controller.x = mate.controller.x + 1;
  me.controller.z = mate.controller.z;
  session.revives.hold('me', true);
  for (let i = 0; i < 80 && !mate.damageable.alive; i++) session.update(0.05);
  prompt.update(0.1, session, { waitingExit: true });
  assert.equal(mate.damageable.alive, true);
  assert.deepEqual(shown.at(-1), { id: 'revive-first', text: null });
});

test('a refused lift ride shows the line for a few seconds, whether or not the person stands in an exit', t => {
  const { session, prompt, shown, down } = rig(t);
  down('m0');
  prompt.update(0.1, session, { refused: true });
  assert.equal(shown.length, 1);
  prompt.update(2.9, session, {});
  assert.equal(shown.length, 1, 'still there');
  prompt.update(0.3, session, {});
  assert.deepEqual(shown.at(-1), { id: 'revive-first', text: null });
});

test('a refused ride with nobody down says nothing', t => {
  const { session, prompt, shown } = rig(t);
  prompt.update(0.1, session, { refused: true });
  assert.deepEqual(shown, []);
});

test('it stays quiet when the person is down themselves, or a revive is in reach, or alone', t => {
  const self = rig(t);
  self.down('me');
  self.prompt.update(0.1, self.session, { waitingExit: true });
  assert.deepEqual(self.shown, [], 'the person is down: their own reason');

  const near = rig(t);
  near.down('m0');
  near.session.playerById('m0').position.x = near.session.playerById('me').position.x + 1;
  near.session.playerById('m0').position.z = near.session.playerById('me').position.z;
  near.prompt.update(0.1, near.session, { waitingExit: true });
  assert.deepEqual(near.shown, [], 'a teammate in reach has the revive prompt already');

  const alone = rig(t, 0);
  alone.down('me');
  alone.prompt.update(0.1, alone.session, { waitingExit: true, refused: true });
  assert.deepEqual(alone.shown, [], 'playing alone nothing is ever emitted');
});

test('dispose takes a shown line away, and a quiet prompt emits nothing', t => {
  const { session, prompt, shown, down } = rig(t);
  prompt.dispose();
  assert.deepEqual(shown, []);
  down('m0');
  prompt.update(0.1, session, { waitingExit: true });
  prompt.dispose();
  assert.deepEqual(shown.at(-1), { id: 'revive-first', text: null });
});

test('the line is worded in both languages', () => {
  assert.equal(new I18n().t(ReviveFirstPrompt.KEY), '先救起倒地的隊友');
  assert.equal(new I18n({ locale: 'en' }).t(ReviveFirstPrompt.KEY), 'Revive your teammate first');
});
