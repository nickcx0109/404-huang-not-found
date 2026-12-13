// burst/core.js — small pure helpers shared by every effect (no THREE, no DOM).

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Deterministic mulberry32 generator with a few convenience methods. */
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const rng = {
    next() {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(a, b) { return a + (b - a) * rng.next(); },
    sign() { return rng.next() < 0.5 ? -1 : 1; },
    /** Integer count from a fractional expectation (3.4 -> 3 or 4) so small counts stay unbiased. */
    count(x) { return Math.floor(x + rng.next()); },
  };
  return rng;
}

// Colour ramps: flat Float32Array of [t, r, g, b, a] stops. rgb may exceed 1 (feeds HDR bloom).
export function makeRamp(stops) {
  const out = new Float32Array(stops.length * 5);
  stops.forEach((s, i) => out.set(s, i * 5));
  return out;
}

/** Writes the ramp colour at `u` (0..1) into out[0..3] = r,g,b,a. */
export function sampleRamp(ramp, u, out) {
  const n = ramp.length / 5;
  if (u <= ramp[0]) { for (let c = 0; c < 4; c++) out[c] = ramp[1 + c]; return out; }
  for (let i = 1; i < n; i++) {
    const t1 = ramp[i * 5];
    if (u <= t1) {
      const t0 = ramp[(i - 1) * 5];
      const f = t1 > t0 ? (u - t0) / (t1 - t0) : 1;
      for (let c = 0; c < 4; c++) out[c] = lerp(ramp[(i - 1) * 5 + 1 + c], ramp[i * 5 + 1 + c], f);
      return out;
    }
  }
  for (let c = 0; c < 4; c++) out[c] = ramp[(n - 1) * 5 + 1 + c];
  return out;
}

// Quality tiers. `count` scales particle numbers; `sort` back-to-front sorts the soft layers;
// `rich` enables the optional layers (dirt clods, embers, extra decals).
const TIERS = {
  high: { count: 1, sort: true, rich: true },
  medium: { count: 0.62, sort: true, rich: true },
  low: { count: 0.34, sort: false, rich: false },
};
export function qualityOf(name) { return TIERS[name] ?? TIERS.medium; }
