import { WaveDirector } from './WaveDirector.js';

/**
 * Wraps a level's director and brings no zombies until session time `releaseAt` (seconds, ctx.time).
 * Until then the wrapped director is started but not clocked and never asked for a spawn, so after the
 * release it behaves as if the run had just begun. Everything GameSession reads is passed through.
 */
export class HeldDirector extends WaveDirector {
  constructor(inner, releaseAt) {
    super();
    if (!inner) throw new TypeError('HeldDirector needs a director to hold');
    if (!Number.isFinite(releaseAt)) throw new RangeError('HeldDirector needs a finite release time');
    this.inner = inner;
    this.releaseAt = releaseAt;
  }

  /** Is the wrapped director still held back at this session time? */
  held(ctx) { return ctx.time + 1e-9 < this.releaseAt; }

  /** Whole seconds until the release (counting up to the next whole second), 0 once released. */
  secondsLeft(ctx) { return Math.max(0, Math.ceil(this.releaseAt - ctx.time - 1e-9)); }

  start(wave, ctx) { this.inner.start(wave, ctx); }

  update(dt, ctx) { if (!this.held(ctx)) this.inner.update(dt, ctx); }

  nextSpawn(ctx, result) { return this.held(ctx) ? false : this.inner.nextSpawn(ctx, result); }

  nextReclaim(ctx) { return this.inner.nextReclaim?.(ctx) ?? null; }

  get openEnded() { return this.inner.openEnded; }

  // WaveDirector's constructor assigns `remaining` before `inner` exists; that first write is ignored.
  get remaining() { return this.inner?.remaining ?? 0; }

  set remaining(value) { if (this.inner) this.inner.remaining = value; }

  get breakSeconds() { return this.inner.breakSeconds; }

  get settings() { return this.inner.settings; }
}
