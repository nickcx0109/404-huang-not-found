// Secondary motion of the helper joints (ponytail, braids, coat hem). Pure maths, no three.js.
//
// Each helper joint is a damped spring on its rotation.x. Its target comes from what HeroMotion already knows:
//   gait (0..1), phase (walk cycle, radians), fall (0..1) and the two leg angles. Nothing here reads the world, so a
//   hero that is not walking only breathes a little, and one that is downed lets its hair fall towards the ground.
// Angles: rotation.x < 0 swings the free end backwards (+Z), > 0 forwards. Everything is clamped, so a bad dt or a
// teleport can never fold a braid through the body.

/** Per-joint rules. `leg` joints follow a leg; the others trail, bounce at the step rate and sway at rest. */
export const SECONDARY_RULES = Object.freeze({
  bob:     { trail: -0.05, bounce: 0.06, lag: 0.4, sway: 0.012, seed: 0.3, fall: 0.3, min: -0.3, max: 0.14, k: 80, c: 9 },
  tail1:   { trail: -0.26, bounce: 0.15, lag: 0.3, sway: 0.03, seed: 1.1, fall: 1.0, min: -0.62, max: 0.12, k: 60, c: 6.5 },
  tail2:   { trail: -0.2, bounce: 0.2, lag: 1.0, sway: 0.05, seed: 2.0, fall: 0.5, min: -0.7, max: 0.2, k: 55, c: 5.5 },
  braidA1: { trail: -0.12, bounce: 0.07, lag: 0.2, sway: 0.02, seed: 0.5, fall: 0.8, min: -0.4, max: 0.08, k: 60, c: 7 },
  braidA2: { trail: -0.1, bounce: 0.11, lag: 0.9, sway: 0.03, seed: 1.4, fall: 0.5, min: -0.5, max: 0.12, k: 55, c: 6 },
  braidB1: { trail: -0.12, bounce: 0.07, lag: 1.5, sway: 0.02, seed: 2.6, fall: 0.8, min: -0.4, max: 0.08, k: 60, c: 7 },
  braidB2: { trail: -0.1, bounce: 0.11, lag: 2.3, sway: 0.03, seed: 3.1, fall: 0.5, min: -0.5, max: 0.12, k: 55, c: 6 },
  hemL:    { leg: 'leftLeg', scale: 0.5, min: -0.55, max: 0.55, k: 120, c: 14 },
  hemR:    { leg: 'rightLeg', scale: 0.5, min: -0.55, max: 0.55, k: 120, c: 14 },
  hemB:    { trail: -0.15, bounce: 0.05, lag: 0.8, sway: 0.015, seed: 0.9, fall: 0, min: -0.4, max: 0.1, k: 55, c: 6 },
});

const STEP = 1 / 120;
const MAX_SUBSTEPS = 12;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export class HeroSecondary {
  /** @param {string[]} joints  helper joint names this hero has (keys of SECONDARY_RULES) */
  constructor(joints, rules = SECONDARY_RULES) {
    this.joints = joints.filter(name => rules[name]);
    this.rules = rules;
    this.time = 0;
    this.state = new Map(this.joints.map(name => [name, { angle: 0, speed: 0 }]));
  }

  target(name, { gait = 0, phase = 0, fall = 0, leftLeg = 0, rightLeg = 0 }) {
    const rule = this.rules[name];
    if (rule.leg) return clamp((rule.leg === 'leftLeg' ? leftLeg : rightLeg) * rule.scale, rule.min, rule.max);
    const standing = 1 - fall;
    const value = standing * (rule.trail * gait + rule.bounce * gait * Math.sin(2 * phase + rule.lag)
      + rule.sway * Math.sin(this.time * 1.7 + rule.seed)) + rule.fall * fall;
    return clamp(value, rule.min, rule.max);
  }

  /**
   * @param {number} dt seconds (any value; non-finite or negative counts as 0)
   * @param {{gait: number, phase: number, fall: number, leftLeg: number, rightLeg: number}} drive
   * @returns {Record<string, number>} rotation.x per helper joint
   */
  update(dt, drive) {
    const span = Number.isFinite(dt) && dt > 0 ? Math.min(dt, MAX_SUBSTEPS * STEP) : 0;
    const steps = Math.max(1, Math.ceil(span / STEP));
    const h = span / steps;
    const out = {};
    for (let i = 0; i < steps && span > 0; i++) {
      this.time += h;
      for (const name of this.joints) {
        const rule = this.rules[name];
        const s = this.state.get(name);
        const accel = rule.k * (this.target(name, drive) - s.angle) - rule.c * s.speed;
        s.speed += accel * h;
        s.angle = clamp(s.angle + s.speed * h, rule.min, rule.max);
      }
    }
    for (const name of this.joints) out[name] = this.state.get(name).angle;
    return out;
  }
}
