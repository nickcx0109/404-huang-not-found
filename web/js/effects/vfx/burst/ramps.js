// burst/ramps.js — colour-over-life ramps ([t, r, g, b, a] stops). rgb above 1 = HDR (bloom feed).
// Fire ramps fade in from alpha 0 and cool from hot yellow-white to dark red; smoke ramps start
// fire-lit (warm) and settle to grey/black.

import { makeRamp } from './core.js';

// Peak values stay near 1 so the game's bloom/ACES chain keeps orange instead of clipping to white;
// only the small FLASH_* and SPARK cores go a little above 1.
export const FIRE_BLAST = makeRamp([[0, 0.9, 0.42, 0.1, 0], [0.05, 0.95, 0.38, 0.07, 1], [0.25, 0.8, 0.22, 0.04, 1],
  [0.6, 0.55, 0.1, 0.02, 0.75], [1, 0.2, 0.03, 0.015, 0]]);
export const FIRE_CORE = makeRamp([[0, 1.0, 0.55, 0.14, 0], [0.07, 1.0, 0.5, 0.1, 1], [0.35, 0.88, 0.3, 0.05, 0.95],
  [0.7, 0.66, 0.15, 0.03, 0.65], [1, 0.3, 0.05, 0.015, 0]]);
export const FIRE_BODY = makeRamp([[0, 0.85, 0.3, 0.05, 0], [0.08, 0.82, 0.26, 0.04, 1], [0.4, 0.66, 0.14, 0.025, 0.92],
  [0.75, 0.4, 0.05, 0.012, 0.6], [1, 0.14, 0.02, 0.01, 0]]);
export const FIRE_EDGE = makeRamp([[0, 0.68, 0.12, 0.03, 0], [0.12, 0.6, 0.08, 0.02, 0.9], [0.5, 0.38, 0.04, 0.012, 0.75],
  [1, 0.14, 0.02, 0.01, 0]]);

export const DUST_WARM = makeRamp([[0, 0.5, 0.34, 0.2, 0], [0.06, 0.48, 0.33, 0.21, 0.5], [0.3, 0.34, 0.28, 0.22, 0.42],
  [0.7, 0.27, 0.235, 0.19, 0.25], [1, 0.22, 0.2, 0.17, 0]]);
export const DIRT = makeRamp([[0, 0.2, 0.15, 0.1, 0], [0.05, 0.2, 0.15, 0.1, 0.9], [0.8, 0.14, 0.11, 0.09, 0.7],
  [1, 0.1, 0.09, 0.08, 0]]);

export const SMOKE_BLAST = makeRamp([[0, 0.42, 0.22, 0.1, 0], [0.08, 0.36, 0.19, 0.09, 0.4], [0.3, 0.17, 0.145, 0.13, 0.38],
  [0.7, 0.2, 0.2, 0.21, 0.2], [1, 0.22, 0.22, 0.23, 0]]);
export const SMOKE_OIL = makeRamp([[0, 0.4, 0.2, 0.08, 0], [0.06, 0.34, 0.16, 0.06, 0.6], [0.2, 0.1, 0.08, 0.07, 0.8],
  [0.6, 0.07, 0.065, 0.065, 0.7], [0.88, 0.14, 0.14, 0.15, 0.3], [1, 0.2, 0.2, 0.21, 0]]);

export const SPARK = makeRamp([[0, 1.5, 1.2, 0.7, 1], [0.2, 1.3, 0.7, 0.22, 1], [0.6, 0.95, 0.32, 0.08, 0.8],
  [1, 0.5, 0.12, 0.04, 0]]);
export const EMBER = makeRamp([[0, 1.5, 0.8, 0.3, 0], [0.08, 1.5, 0.75, 0.25, 1], [0.5, 1.2, 0.45, 0.12, 0.85],
  [1, 0.5, 0.12, 0.05, 0]]);
export const FLASH_WHITE = makeRamp([[0, 1.4, 1.2, 0.8, 1], [0.4, 1.2, 0.75, 0.3, 0.6], [1, 0.9, 0.32, 0.08, 0]]);
export const FLASH_ORANGE = makeRamp([[0, 1.25, 0.85, 0.35, 1], [0.5, 1.1, 0.5, 0.14, 0.5], [1, 0.8, 0.24, 0.05, 0]]);
