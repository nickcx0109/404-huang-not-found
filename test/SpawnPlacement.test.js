import test from 'node:test';
import assert from 'node:assert/strict';
import { RingPlacement, WoodsEdgePlacement, createPlacement } from '../web/js/game/horde/SpawnPlacement.js';

const ROUTE = [[0, 8], [0, -100], [90, -100], [90, -194]];
const WOODS = { inner: 6.6, outer: 8.1 };
const yes = () => true;

function rolls(...values) {
  return () => values.shift();
}

test('RingPlacement puts the point on the ring and uses no randomness', () => {
  const out = {};
  const rng = () => { throw new Error('no roll expected'); };
  assert.equal(new RingPlacement().place({ x: 1, z: 2 }, Math.PI / 2, 10, rng, yes, out), true);
  assert.ok(Math.abs(out.x - (1 - 10)) < 1e-9 && Math.abs(out.z - 2) < 1e-9);
});

test('WoodsEdgePlacement moves the ring point across the road to the edge, same side, same distance along', () => {
  const woods = new WoodsEdgePlacement(WOODS, ROUTE);
  const out = {};
  // On leg A (x = 0, heading -Z): a point 20 m ahead and a little to +X lands at x 6.6..8.1, same z.
  assert.equal(woods.place({ x: 0, z: 0 }, -0.1, 20, rolls(0), yes, out), true);
  assert.ok(Math.abs(out.x - 6.6) < 1e-9, `x ${out.x}`);
  assert.ok(Math.abs(out.z - -20 * Math.cos(0.1)) < 1e-9);
  assert.equal(woods.place({ x: 0, z: 0 }, 0.1, 20, rolls(1), yes, out), true);
  assert.ok(Math.abs(out.x - -8.1) < 1e-9, 'the other side');
  // On leg B (z = -100, heading +X): the edge is measured in z.
  assert.equal(woods.place({ x: 40, z: -100 }, -Math.PI / 2 + 0.3, 25, rolls(0.5), yes, out), true);
  assert.ok(Math.abs(Math.abs(out.z + 100) - 7.35) < 1e-9, `z ${out.z}`);
  for (let n = 0; n < 200; n++) {
    const heading = (n / 200) * Math.PI * 2;
    if (!woods.place({ x: 0, z: -50 }, heading, 18 + (n % 30), Math.random, yes, out)) continue;
    const road = woods.distanceToRoad(out.x, out.z);
    assert.ok(road >= WOODS.inner - 1e-9 && road <= WOODS.outer + 1e-9, `road distance ${road}`);
  }
});

test('WoodsEdgePlacement drops a point that lands on another leg of the road or in a direction not taken', () => {
  const woods = new WoodsEdgePlacement(WOODS, ROUTE);
  const out = {};
  // Near the first corner: the ring point (3, -96) is nearest leg A, but its edge (7.35, -96) is 4 m from leg B.
  assert.equal(woods.place({ x: 0, z: -80 }, Math.atan2(-3, 16), Math.hypot(3, 16), rolls(0.5), yes, out), false);
  assert.equal(woods.place({ x: 0, z: 0 }, -0.1, 20, rolls(0), () => false, out), false);
});

test('createPlacement: the woods only with a woods block, which needs a route', () => {
  assert.ok(createPlacement({ woods: null }) instanceof RingPlacement);
  assert.ok(createPlacement({ woods: WOODS, route: ROUTE }) instanceof WoodsEdgePlacement);
  assert.throws(() => new WoodsEdgePlacement(WOODS, null), TypeError);
});
