import { MeleeWeapon } from './MeleeWeapon.js';

/** A trigger pull readies one melee strike. The shared simulation commits it at the deadline. */
export class WindupMeleeWeapon extends MeleeWeapon {
  constructor({ windupSeconds, ...settings }) {
    super(settings);
    if (!(windupSeconds > 0 && Number.isFinite(windupSeconds))) throw new TypeError('Invalid wind-up duration');
    this.windupSeconds = windupSeconds;
    this.windupEndsAt = null;
  }

  fire(ctx) {
    if (this.windupEndsAt !== null || ctx.time + 1e-9 < this.nextFireAt) return false;
    if (this.friendlyFireBlocked(ctx, this.createShot(ctx))) return false;
    this.windupEndsAt = ctx.time + this.windupSeconds;
    return true;
  }

  windupSecondsLeft(time) {
    return this.windupEndsAt === null ? null : Math.max(0, this.windupEndsAt - time);
  }

  update(dt, ctx) {
    if (this.windupEndsAt === null || ctx.time + 1e-9 < this.windupEndsAt) return;
    this.cancelWindup();
    const owner = ctx.session.playerById(this.ownerId);
    if (!ctx.session.canUseWeapon(owner, this) || owner.weapons.current !== this) return;
    // Local human and AI seats share ctx.aim with immediate actions. The delayed strike
    // samples its own player's current pose without changing anyone else's aim.
    const aim = { origin: {}, direction: {} };
    owner.aimInto(aim);
    super.fire({ ...ctx, aim });
  }

  cancelWindup() {
    this.windupEndsAt = null;
  }

  holster() {
    this.cancelWindup();
  }

  drop() {
    this.cancelWindup();
    super.drop();
  }
}
