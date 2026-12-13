import test from 'node:test';
import assert from 'node:assert/strict';

const { HeroSecondary, SECONDARY_RULES } = await import('../web/js/play/refined/HeroSecondary.js');

const walking = (extra = {}) => ({ gait: 1, phase: 0, fall: 0, leftLeg: 0, rightLeg: 0, ...extra });

function run(joint, seconds, drive, dt = 1 / 60) {
  const s = new HeroSecondary([joint]);
  let out;
  const trace = [];
  for (let t = 0; t < seconds; t += dt) {
    const d = typeof drive === 'function' ? drive(t) : drive;
    out = s.update(dt, d)[joint];
    trace.push(out);
  }
  return trace;
}

test('hair trails backwards while walking, stays inside its limits, and settles after stopping', () => {
  const rule = SECONDARY_RULES.tail1;
  let phase = 0;
  const walk = run('tail1', 3, () => walking({ phase: (phase += 0.1) }));
  const mean = walk.slice(60).reduce((a, b) => a + b, 0) / (walk.length - 60);
  assert.ok(mean < -0.1, 'trails behind on average: ' + mean);
  for (const a of walk) assert.ok(a >= rule.min && a <= rule.max);
  const rest = run('tail1', 4, walking({ gait: 0 }));
  assert.ok(Math.abs(rest.at(-1)) < 0.06, 'at rest: ' + rest.at(-1));
});

test('a downed hero lets hair fall towards the ground (forward in the body frame)', () => {
  const trace = run('braidA1', 2, walking({ gait: 0, fall: 1 }));
  // Forward swing is capped (hair must not fold into the back): it reaches the cap.
  assert.ok(Math.abs(trace.at(-1) - SECONDARY_RULES.braidA1.max) < 0.01, String(trace.at(-1)));
});

test('hem panels follow their leg, at a fraction of its swing', () => {
  const s = new HeroSecondary(['hemL', 'hemR']);
  let out;
  for (let i = 0; i < 120; i++) out = s.update(1 / 60, walking({ leftLeg: 0.4, rightLeg: -0.4 }));
  assert.ok(Math.abs(out.hemL - 0.4 * SECONDARY_RULES.hemL.scale) < 0.02);
  assert.ok(Math.abs(out.hemR + 0.4 * SECONDARY_RULES.hemR.scale) < 0.02);
});

test('bad time steps cannot blow it up: 0, negative, NaN, Infinity and a 10 s hitch', () => {
  const s = new HeroSecondary(['tail1', 'tail2', 'hemB']);
  for (const dt of [0, -1, NaN, Infinity, 10, 1e-9, 0.5]) {
    const out = s.update(dt, walking({ phase: 3 }));
    for (const [name, v] of Object.entries(out)) {
      assert.ok(Number.isFinite(v) && v >= SECONDARY_RULES[name].min && v <= SECONDARY_RULES[name].max, name + ' ' + dt);
    }
  }
});

test('deterministic: the same inputs give the same motion', () => {
  const a = run('tail2', 2, t => walking({ phase: t * 7 }));
  const b = run('tail2', 2, t => walking({ phase: t * 7 }));
  assert.deepEqual(a, b);
});

test('unknown joint names are ignored', () => {
  assert.deepEqual(new HeroSecondary(['nope']).update(1 / 60, walking()), {});
});
