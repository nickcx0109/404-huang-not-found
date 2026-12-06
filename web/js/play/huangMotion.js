import { HeroMotion } from './heroMotion.js';

/** Huang's empty hands hang almost straight (hero arms are weapon grips). */
export const HUANG_ARMS = Object.freeze([0.06, 0.06]);

/** Share of the rise he spends lying still (0.5 s of 2.5 s), raising his right arm once. */
export const HUANG_LIE_SHARE = 0.2;

const clamp01 = value => Math.max(0, Math.min(1, value));

/** 0 lying .. 1 upright for a rise of 0..1: 0 during the lie share, then smoothstep. */
export function huangStand(rise) {
  const t = clamp01((rise - HUANG_LIE_SHARE) / (1 - HUANG_LIE_SHARE));
  return t * t * (3 - 2 * t);
}

/** Height the right arm is lifted to during the lie share (sin bump, 0 at both ends). */
export function huangWave(rise) {
  return rise >= HUANG_LIE_SHARE ? 0 : Math.sin(Math.PI * clamp01(rise / HUANG_LIE_SHARE));
}

/** A hero's walk, plus lying face down and getting up while `rise` goes 0..1. Pure pose maths, no three. */
export class HuangMotion extends HeroMotion {
  constructor(arms = HUANG_ARMS) {
    super(arms);
    this._lying = {};
  }

  /** @returns {{fallAngle: number, hipHeight: number, chest: number, leftLeg: number, rightLeg: number, leftArm: number, rightArm: number}} */
  update(dt, { x, z, rise = 1 }) {
    // Always the walk first, so the position history and the stride stay current across the rise.
    const walk = super.update(dt, { x, z, downed: false });
    const stand = huangStand(rise);
    if (stand >= 1) return walk;
    const fallAngle = (1 - stand) * Math.PI / 2;
    const pose = this._lying;
    pose.fallAngle = fallAngle;
    pose.hipHeight = 0.86 - Math.sin(fallAngle) * 0.72;
    pose.chest = -0.45 * Math.sin(stand * Math.PI);
    pose.leftLeg = 0;
    pose.rightLeg = 0;
    pose.leftArm = this.arms[0] * stand + 0.28 * (1 - stand);
    pose.rightArm = this.arms[1] * stand + (0.38 + 1.1 * huangWave(rise)) * (1 - stand);
    return pose;
  }
}
