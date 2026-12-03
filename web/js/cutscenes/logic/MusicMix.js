function fail(message) {
  throw new RangeError(message);
}

function number(value, fallback, label, max = Infinity) {
  if (value === undefined) return fallback;
  if (!(Number.isFinite(value) && value >= 0 && value <= max)) fail(`music ${label} must be a number from 0 to ${max}`);
  return value;
}

/**
 * The `music` block of a cutscene script:
 *
 *   src       music file, relative to the script
 *   volume    0 to 1 (default 0.8)
 *   fadeIn    seconds to fade in from the start of the cutscene (default 1)
 *   fadeOut   seconds to fade out before the end (default 1.5)
 *   duck      volume multiplier while someone speaks, 0 to 1 (default 0.35)
 *   duckFade  seconds the music takes to go down or come back (default 0.3)
 *   loop      repeat the file if it is shorter than the cutscene (default true)
 *
 * Returns `null` when there is no music.
 */
export function parseMusic(spec) {
  if (spec === undefined || spec === null) return null;
  if (typeof spec.src !== 'string' || !spec.src.trim()) fail('music needs a src file path');
  if (spec.loop !== undefined && typeof spec.loop !== 'boolean') fail('music loop must be true or false');
  return {
    src: spec.src,
    volume: number(spec.volume, 0.8, 'volume', 1),
    fadeIn: number(spec.fadeIn, 1, 'fadeIn'),
    fadeOut: number(spec.fadeOut, 1.5, 'fadeOut'),
    duck: number(spec.duck, 0.35, 'duck', 1),
    duckFade: number(spec.duckFade, 0.3, 'duckFade'),
    loop: spec.loop ?? true,
  };
}

/** 0 to 1: the fade-in and fade-out envelope at time `t` of a cutscene that lasts `total` seconds. */
export function musicFade(t, total, { fadeIn, fadeOut }) {
  const up = fadeIn > 0 ? t / fadeIn : 1;
  const down = fadeOut > 0 ? (total - t) / fadeOut : 1;
  return Math.min(1, Math.max(0, Math.min(up, down)));
}

/**
 * Lowers the music while a voice is speaking. `level` glides between 1 and `duck`
 * so the volume change is a smooth ramp, not a jump.
 */
export class Ducker {
  constructor({ duck, duckFade }) {
    this.duck = duck;
    this.rate = duckFade > 0 ? (1 - duck) / duckFade : Infinity;
    this.level = 1;
  }

  /** Moves `level` towards the target for `dt` seconds and returns it. */
  step(dt, speaking) {
    const target = speaking ? this.duck : 1;
    const move = this.rate * Math.max(0, dt);
    this.level = this.level < target ? Math.min(target, this.level + move) : Math.max(target, this.level - move);
    return this.level;
  }
}

/** The element volume (0 to 1) for the music at time `t`. */
export function musicVolume(t, total, music, duckLevel = 1) {
  return music.volume * musicFade(t, total, music) * duckLevel;
}
