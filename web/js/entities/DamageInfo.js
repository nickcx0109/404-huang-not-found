export class DamageInfo {
  constructor({ amount, sourceId = null, targetId, hitPart = 'body', kind = 'bullet', friendlyFire = false, weaponId = null, fixed = false }) {
    if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Damage must be finite and nonnegative');
    if (targetId === undefined || targetId === null) throw new TypeError('Damage needs a targetId');
    this.amount = amount;
    this.sourceId = sourceId;
    this.targetId = targetId;
    this.hitPart = hitPart;
    this.kind = kind;
    /** Id of the weapon that dealt it (e.g. 'katana'), or null for things that are not a weapon's hit. */
    this.weaponId = weaponId;
    /** Area damage may hit its source's own body, either team, and persist after its source goes down. */
    this.friendlyFire = Boolean(friendlyFire);
    /** True when the amount is final: the session's damage rules (headshot) leave it as it is. */
    this.fixed = Boolean(fixed);
    Object.freeze(this);
  }

  withAmount(amount) {
    return new DamageInfo({ ...this, amount });
  }
}
