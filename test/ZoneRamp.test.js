import test from 'node:test';
import assert from 'node:assert/strict';
import { ZoneRamp } from '../web/js/game/horde/ZoneRamp.js';
import { HordeRamp } from '../web/js/game/horde/HordeRamp.js';

/** A ramp at a fixed strength that notes the surveys, standing in for the route ramp. */
class HalfRamp extends HordeRamp {
  constructor() { super(); this.surveyed = 0; }
  get strength() { return 0.5; }
  survey(standing) { this.surveyed += standing.length; }
  count(full) { return Math.max(1, Math.round(full * 0.5)); }
  interval(seconds) { return seconds / 0.5; }
  weight(type, full) { return full * 2; }
}

const zones = trickle => ({ trickle });
const trickleOf = ({ maxAlive, interval, batch }) => ({ interval, maxAliveFor: () => maxAlive, batchFor: () => batch });
const TRICKLE = trickleOf({ maxAlive: 20, interval: 6, batch: 10 });

test('outside a cleared zone everything passes through the wrapped ramp untouched', () => {
  const inner = new HalfRamp();
  const ramp = new ZoneRamp(inner, zones(null));
  assert.ok(ramp instanceof HordeRamp);
  assert.equal(ramp.strength, 0.5);
  assert.equal(ramp.count(12), 6);
  assert.equal(ramp.interval(4), 8);
  assert.equal(ramp.weight('walker', 10), 20);
  assert.equal(ramp.batch(), 1, 'one at a time outside a cleared zone');
  ramp.survey([{}, {}]);
  assert.equal(inner.surveyed, 2);
});

test('in a cleared zone the zone sets the head count, the wait and the batch', () => {
  const ramp = new ZoneRamp(new HordeRamp(), zones(TRICKLE));
  assert.equal(ramp.count(6), 20);
  assert.equal(ramp.interval(4), 6);
  assert.equal(ramp.batch(), 10);
  assert.equal(ramp.weight('runner', 33), 33, 'the mix of kinds is not touched');
});

test('the zone replaces the wrapped ramp in both directions: more and sooner as well as less', () => {
  const thin = new ZoneRamp(new HalfRamp(), zones(TRICKLE));
  assert.equal(thin.count(2), 20, 'a ramp thinner than the cap is raised to it');
  assert.equal(thin.interval(4), 6, 'a wait longer than the interval is shortened to it');
  const quiet = new ZoneRamp(new HalfRamp(), zones(trickleOf({ maxAlive: 2, interval: 6, batch: 1 })));
  assert.equal(quiet.count(12), 2, 'and a cap below the ramp still lowers it');
});

test('the batch of the wrapped ramp shows through outside a cleared zone', () => {
  class PairRamp extends HordeRamp { batch() { return 2; } }
  const state = { trickle: null };
  const ramp = new ZoneRamp(new PairRamp(), state);
  assert.equal(ramp.batch(), 2);
  state.trickle = TRICKLE;
  assert.equal(ramp.batch(), 10);
});

test('it follows the zones live: the trickle starts and stops as they say', () => {
  const state = { trickle: null };
  const ramp = new ZoneRamp(new HordeRamp(), state);
  assert.equal(ramp.count(6), 6);
  state.trickle = TRICKLE;
  assert.equal(ramp.count(6), 20);
  state.trickle = null;
  assert.equal(ramp.count(6), 6);
});

test('it refuses a missing ramp or zones', () => {
  assert.throws(() => new ZoneRamp({}, zones(null)), /HordeRamp/);
  assert.throws(() => new ZoneRamp(new HordeRamp(), null), /EncounterZones/);
});
