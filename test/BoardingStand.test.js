import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardingStand, REVIVE_OFFER_VERB } from '../web/js/play/BoardingStand.js';
import { ReviveInteraction } from '../web/js/pickups/ReviveInteraction.js';

const body = (id, x, downed = false) => ({ id, position: { x, z: 0 }, downed, damageable: { alive: true } });

test('single player: the boarding prompt sees the player only while they can move and have nobody to revive', () => {
  const me = body('p1', 0);
  const mate = body('p2', 1);
  const session = { canMove: true, revives: new ReviveInteraction([me, mate]) };
  const locate = BoardingStand.local(session, me);
  assert.equal(locate(), me);
  mate.downed = true;
  assert.equal(locate(), null, 'E revives first, so 「按 E 上車」 is not offered');
  mate.position.x = 10;
  assert.equal(locate(), me, 'out of revive reach the prompt is back');
  session.canMove = false;
  assert.equal(locate(), null);
});

test('online: a revive offer in the snapshot means E revives first', () => {
  assert.equal(new ReviveInteraction([]).offerFor(body('a', 0), {}), null);
  const offer = new ReviveInteraction([body('a', 0), body('b', 1, true)]).offerFor(body('a', 0), {});
  assert.equal(offer.verb, REVIVE_OFFER_VERB, 'the same verb the server writes into the offer');
  assert.equal(BoardingStand.revivesFirst({ offer }), true);
  assert.equal(BoardingStand.revivesFirst({ offer: { verb: 'PICK UP' } }), false);
  assert.equal(BoardingStand.revivesFirst({ offer: null }), false);
  assert.equal(BoardingStand.revivesFirst(null), false);
});
