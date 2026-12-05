/** A 32-bit seeded generator (mulberry32-style) giving [0, 1); a seed of 0 still gives a valid stream. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A different stream for each (seed, salt) pair. */
export function derivedRandom(seed, salt) {
  return seededRandom(Math.imul(seed >>> 0, 2654435761) ^ Math.imul(salt + 1, 0x9E3779B9));
}
