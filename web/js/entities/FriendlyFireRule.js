import { DamageInfo } from './DamageInfo.js';
import { DamageRule } from './DamagePipeline.js';

export const FRIENDLY_FIRE_MULTIPLIER = 0.5;

/** The session applies this rule to damage between distinct player seats. */
export class FriendlyFireRule extends DamageRule {
  modify(info) {
    return new DamageInfo({ ...info, hitPart: 'body', amount: info.amount * FRIENDLY_FIRE_MULTIPLIER });
  }
}
