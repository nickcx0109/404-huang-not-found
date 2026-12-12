import test from 'node:test';
import assert from 'node:assert/strict';
import { Audience } from '../web/js/cutscenes/Audience.js';
import { OnlineScreening } from '../web/js/play/OnlineScreening.js';
import { I18n } from '../web/js/i18n/I18n.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';

const room = (state, players = {}) => ({ code: 'ABCD', you: 'p1', level: 'ch1', state, cutscene: state === 'watching' ? 'opening' : undefined,
  players: [{ id: 'p1', name: '甲' }, { id: 'p2', name: '乙' }, { id: 'p3', name: 'AI 1', bot: true }]
    .map(player => ({ ...player, ...players[player.id] })) });

function setup(result = new Promise(() => {}), warnings = []) {
  const sent = [];
  const plays = [];
  const client = { skipCutscene: () => sent.push('skip'), watched: () => sent.push('watched') };
  const screening = new OnlineScreening({ client, i18n: new I18n(), play: (id, options) => { plays.push({ id, ...options }); return result; }, warn: message => warnings.push(message) });
  const words = [];
  const overlay = { setSkipText: (hint, note) => words.push([hint, note]) };
  return { screening, sent, plays, words, overlay };
}

test('a viewer on their own skips at once and waits for nobody', () => {
  const audience = new Audience();
  let skipped = 0;
  audience.skipHeld(() => skipped++);
  assert.equal(skipped, 1);
  assert.equal(audience.signal, null);
  assert.equal(audience.finished(), undefined);
});

test('holding Space online only asks, and the hint says who has asked', () => {
  const { screening, sent, plays, words, overlay } = setup();
  screening.sync(room('watching'));
  screening.sync(room('watching'));
  assert.equal(plays.length, 1, 'one showing per screening');
  assert.equal(plays[0].id, 'opening');
  const { audience } = plays[0];
  audience.attach(overlay);
  audience.skipHeld(() => assert.fail('one player cannot skip for the team'));
  assert.deepEqual(sent, ['skip']);
  screening.sync(room('watching', { p2: { skipped: true } }));
  assert.deepEqual(words.at(-1), ['長按空白鍵跳過', '乙 已跳過']);
  screening.sync(room('watching', { p1: { skipped: true }, p2: { skipped: true } }));
  assert.deepEqual(words.at(-1), ['已投跳過，等隊友', '甲、乙 已跳過']);
});

test('a page that finished waits on the last picture until the team moves on', async () => {
  const { screening, sent, plays, words, overlay } = setup();
  screening.sync(room('watching'));
  const { audience } = plays[0];
  audience.attach(overlay);
  let closed = false;
  const held = audience.finished().then(() => { closed = true; });
  assert.deepEqual(sent, ['watched']);
  assert.deepEqual(words.at(-1), ['等 乙 看完', '']);
  screening.sync(room('watching'));
  assert.deepEqual(sent, ['watched', 'watched'], 'said again while the server has not heard');
  screening.sync(room('watching', { p1: { watched: true } }));
  assert.equal(sent.length, 2);
  assert.equal(closed, false);
  screening.sync(room('playing'));
  await held;
  assert.equal(closed, true);
  assert.equal(screening.running, false);
});

test('a cutscene that cannot be shown does not hold the team, and says so in the console', async () => {
  const warnings = [];
  const { screening, sent } = setup(Promise.resolve('missing'), warnings);
  screening.sync(room('watching'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sent, ['watched']);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /opening.*missing/);
});

test('the page calls the state cutscene while the room watches', () => {
  assert.equal(new NetworkedSession({ you: 'p1', room: room('watching') }).state, 'cutscene');
});
