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
const TRICKLE = { maxAlive: 2, interval: 6 };

test('outside a cleared zone everything passes through the wrapped ramp untouched', () => {
  const inner = new HalfRamp();
  const ramp = new ZoneRamp(inner, zones(null));
  assert.ok(ramp instanceof HordeRamp);
  assert.equal(ramp.strength, 0.5);
  assert.equal(ramp.count(12), 6);
  assert.equal(ramp.interval(4), 8);
  assert.equal(ramp.weight('walker', 10), 20);
  ramp.survey([{}, {}]);
  assert.equal(inner.surveyed, 2);
});

test('in a cleared zone the head count is capped at the trickle and the wait is at least its interval', () => {
  const ramp = new ZoneRamp(new HordeRamp(), zones(TRICKLE));
  assert.equal(ramp.count(6), 2);
  assert.equal(ramp.interval(4), 6);
  assert.equal(ramp.weight('runner', 33), 33, 'the mix of kinds is not touched');
});

test('the trickle only ever lowers what the wrapped ramp allows', () => {
  const thin = new ZoneRamp(new HalfRamp(), zones(TRICKLE));
  assert.equal(thin.count(2), 1, 'a ramp already thinner than the cap stays thinner');
  assert.equal(thin.interval(4), 8, 'a wait already longer than the interval stays longer');
  assert.equal(thin.count(12), 2);
});

test('it follows the zones live: the trickle starts and stops as they say', () => {
  const state = { trickle: null };
  const ramp = new ZoneRamp(new HordeRamp(), state);
  assert.equal(ramp.count(6), 6);
  state.trickle = TRICKLE;
  assert.equal(ramp.count(6), 2);
  state.trickle = null;
  assert.equal(ramp.count(6), 6);
});

test('it refuses a missing ramp or zones', () => {
  assert.throws(() => new ZoneRamp({}, zones(null)), /HordeRamp/);
  assert.throws(() => new ZoneRamp(new HordeRamp(), null), /EncounterZones/);
});
