// Shared pieces of the three refined bodies. Everything is built from a handful of helpers on top of
// HeroRig's `part`: faceted prisms, plates (a single quad) and lofts (one continuous skin over a stack of rings).
// Metres in the 1.8 m bind pose, facing -Z, so the back of a hero is +Z and a ring's vertex angle theta has
// x = sin(theta), z = cos(theta): theta = 0 is the back, 90 deg the hero's right, 180 deg the front, 270 deg the left.

const DEG = Math.PI / 180;
export const deg = d => d * DEG;

/** Multiplies an 0xRRGGBB colour by f: the darker/lighter cloth of the same garment, so palettes follow `look`. */
export function shade(hex, f) {
  const channel = shift => Math.max(0, Math.min(255, Math.round(((hex >> shift) & 255) * f)));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** Blend of two colours, t = 0 is a, 1 is b. */
export function mix(a, b, t) {
  const channel = shift => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export const EYE = 0x1d1614;
export const LIP = 0xa96b5c;
export const SOLE = 0x1c1c1f;

/** `part` with `flat` (own normals per face, baked top-light) on by default: the cut of the low-poly shows. */
export function faceted(part) {
  return (joint, tint, x, y, z, w, h, d, taper = 0.8, tilt = 0, opts = {}) => {
    const o = typeof opts === 'number' ? { glow: opts } : opts;
    return part(joint, tint, x, y, z, w, h, d, taper, tilt, { flat: true, ...o });
  };
}

/** A single quad on the front (-Z) or back of the body: paint, seams, pockets, buckles. `taper` widens the top edge. */
export function plate(part, joint, tint, x, y, z, w, h, { tilt = 0, taper = 1, back = false, tone = 1 } = {}) {
  part(joint, tint, x, y, z, w, h, 0.001, taper, tilt, { plate: back ? 'back' : true, tone });
}

/** A loft: `rings` (see HeroRig.buildHeroGeometry) in one call; the arguments of the box round it are for bookkeeping. */
export function loft(part, joint, tint, rings, opts = {}) {
  const ys = rings.map(r => r.y);
  const bottom = Math.min(...ys), top = Math.max(...ys);
  const w = Math.max(...rings.map(r => r.w)), d = Math.max(...rings.map(r => r.d));
  const cx = rings.reduce((s, r) => s + (r.cx ?? 0), 0) / rings.length;
  const cz = rings.reduce((s, r) => s + (r.cz ?? 0), 0) / rings.length;
  part(joint, tint, cx, (top + bottom) / 2, cz, w, Math.max(0.001, top - bottom), d, 1, 0, { flat: true, ...opts, rings });
}

/** Ring of a profile (rings listed bottom-to-top) at height y, linearly interpolated. */
export function profileAt(rings, y) {
  const lo = rings.filter(r => r.y <= y).pop() ?? rings[0];
  const hi = rings.find(r => r.y >= y) ?? rings[rings.length - 1];
  if (lo === hi) return { ...lo };
  const t = (y - lo.y) / (hi.y - lo.y);
  const out = { y };
  for (const key of ['cx', 'cz', 'w', 'd']) out[key] = (lo[key] ?? 0) + ((hi[key] ?? 0) - (lo[key] ?? 0)) * t;
  return out;
}

/** z of the flat front (or back) face of a loft profile at height y; `sides` is the polygon's side count. */
export const frontZ = (rings, y, sides = 8) => { const r = profileAt(rings, y); return r.cz - r.d / 2 * Math.cos(Math.PI / sides); };
export const backZ = (rings, y, sides = 8) => { const r = profileAt(rings, y); return r.cz + r.d / 2 * Math.cos(Math.PI / sides); };

// ---------------------------------------------------------------- head

/** The skull: eight sides with a flat face to the front. Hair is built from the same profile, so it never pokes through. */
export const HEAD_PROFILE = Object.freeze([
  { y: 1.502, cx: 0, cz: -0.112, w: 0.07, d: 0.082 },   // chin
  { y: 1.527, cx: 0, cz: -0.088, w: 0.128, d: 0.15 },   // jaw
  { y: 1.572, cx: 0, cz: -0.068, w: 0.17, d: 0.192 },   // cheek, ears
  { y: 1.625, cx: 0, cz: -0.062, w: 0.186, d: 0.206 },  // brow
  { y: 1.69, cx: 0, cz: -0.06, w: 0.188, d: 0.208 },    // forehead
  { y: 1.735, cx: 0, cz: -0.058, w: 0.15, d: 0.17 },    // crown shoulder
  { y: 1.757, cx: 0, cz: -0.056, w: 0.082, d: 0.092 },  // top
]);
const HEAD_SIDES = 8, HEAD_PHASE = Math.PI / 8;
export const faceZ = y => frontZ(HEAD_PROFILE, y, HEAD_SIDES);

/** Skin of the head (jaw line, cheekbones, brow), ears, nose, eyes, brows, lips. `t`: skin, brow. */
export function addHead(t, part, f, { earring = false } = {}) {
  loft(part, 'head', t.skin, HEAD_PROFILE, { sides: HEAD_SIDES, phase: HEAD_PHASE, ao: 0.06, caps: 'both' });
  // Nose: a wedge standing off the face, narrower at the tip.
  part('head', t.skin, 0, 1.6, faceZ(1.6) - 0.012, 0.034, 0.066, 0.036, 0.5, 0, { sides: 4, caps: 'bottom', flat: true, ao: 0 });
  plate(part, 'head', LIP, 0, 1.55, faceZ(1.55) - 0.003, 0.046, 0.011);
  for (const side of [-1, 1]) {
    part('head', t.skin, side * 0.096, 1.598, -0.052, 0.022, 0.05, 0.04, 1, 0, { sides: 4, caps: 'none', flat: true, ao: 0 });
    plate(part, 'head', EYE, side * 0.047, 1.632, faceZ(1.632) - 0.002, 0.042, 0.02);
    plate(part, 'head', t.brow, side * 0.048, 1.66, faceZ(1.66) - 0.002, 0.056, 0.012, { tilt: side * -0.12 });
  }
  void f; void earring;
}

/** A straight rod from (y0, z0) to (y1, z1) at x: a braid link, a strap, a cornrow. `end` scales the far end. */
export function rod(part, joint, tint, x, y0, z0, y1, z1, w, d, { end = 1, sides = 4, caps = 'none', ...rest } = {}) {
  const dy = y1 - y0, dz = z1 - z0;
  part(joint, tint, x, (y0 + y1) / 2, (z0 + z1) / 2, w, Math.hypot(dy, dz), d, end, 0,
    { sides, caps, flat: true, pitch: Math.atan2(dz, dy), ...rest });
}

/** Neck: one tapered tube from the collar bone to under the jaw. */
export function addNeck(t, part) {
  loft(part, 'chest', mix(t.skin, 0x000000, 0.12), [
    { y: 1.535, cx: 0, cz: -0.052, w: 0.092, d: 0.1 },
    { y: 1.44, cx: 0, cz: -0.034, w: 0.108, d: 0.112 },
  ], { sides: 6, caps: 'none', phase: Math.PI / 6, ao: 0.2 });
}

/**
 * A hair shell: a closed cap over the crown plus an open sheet round the sides and back, built on the head profile so it
 * sits `pad` outside the skull everywhere (no skin through the hair, no hair through the forehead). The front stays
 * open for the face; fringes are added by the caller.
 *   cap:   [{ y, pad }] ascending, from the hairline up
 *   sheet: [{ y, pad, back = 0, side = 0, dyBack = 0, dyFront = 0, joint, tint }] from the hairline down
 *   gap:   half-width in degrees of the open front sector
 */
export function addHairShell(part, joint, tint, { cap = null, sheet, gap = 50, capSides = 8, sheetSteps = 6, tone = 1 }) {
  const ring = (y, pad, extra = {}) => {
    const p = profileAt(HEAD_PROFILE, y);
    const back = extra.back ?? 0, side = extra.side ?? 0;
    return { y, cx: 0, cz: p.cz + back / 2, w: p.w + pad * 2 + side * 2, d: p.d + pad * 2 + back,
      joint: extra.joint, tint: extra.tint, dy: extra.dy, tone: extra.tone };
  };
  if (cap) loft(part, joint, tint, cap.map(c => ring(c.y, c.pad)), { sides: capSides, phase: HEAD_PHASE, ao: 0.05, caps: 'top', tone });
  const arc = [deg(180 + gap), deg(540 - gap)];
  const dyOf = (a, b) => (k, theta) => {
    const c = Math.cos(theta);
    return c > 0 ? -a * c : b * -c;
  };
  loft(part, joint, tint, sheet.map(s => ring(s.y, s.pad, { ...s,
    dy: dyOf(s.dyBack ?? 0, s.dyFront ?? 0) })), { sides: sheetSteps, arc, ao: 0.1, tone });
}

// ---------------------------------------------------------------- body

/** Torso skin: rings from the hem up to the neck; the lower ones ride the hips, the upper ones the chest. */
export const TORSO_PROFILE = Object.freeze([
  { y: 0.84, cx: 0, cz: 0.0, w: 0.35, d: 0.235 },
  { y: 0.92, cx: 0, cz: 0.0, w: 0.34, d: 0.23 },
  { y: 1.0, cx: 0, cz: 0.0, w: 0.3, d: 0.208 },
  { y: 1.1, cx: 0, cz: 0.0, w: 0.31, d: 0.215 },
  { y: 1.22, cx: 0, cz: 0.0, w: 0.35, d: 0.24 },
  { y: 1.34, cx: 0, cz: 0.0, w: 0.39, d: 0.245 },
  { y: 1.41, cx: 0, cz: 0.0, w: 0.43, d: 0.228 },
  { y: 1.455, cx: 0, cz: -0.012, w: 0.25, d: 0.17 },
  { y: 1.505, cx: 0, cz: -0.03, w: 0.1, d: 0.1 },
]);

/**
 * A torso loft from a profile (ascending). `bands` colours the band above the named heights: [[y, tint]].
 * `back` lists hem rings (heights) whose rear vertices ride `hemB`, so a short jacket lifts as the hero walks.
 */
export function addTorso(part, tint, profile, { bands = [], hemBack = [], pleats = {}, tone = {}, bottomCap = false } = {}) {
  const rings = profile.map(p => {
    const hips = p.y <= 1.04;
    const riding = hemBack.includes(p.y);
    const band = bands.find(([y]) => Math.abs(y - p.y) < 1e-6);
    return { ...p, joint: riding ? (k, theta) => (Math.cos(theta) > 0.2 ? 'hemB' : 'hips') : hips ? 'hips' : 'chest',
      tint: band ? band[1] : tint, pleat: pleats[p.y] ?? 0, tone: tone[p.y] ?? 1 };
  });
  loft(part, 'chest', tint, rings, { sides: 8, phase: Math.PI / 8, caps: bottomCap ? 'both' : 'top', ao: 0.08 });
}

/** Hips and upper thighs in trousers colour: what a short jacket or an open coat shows below the belt. */
export function addPelvis(t, part) {
  loft(part, 'hips', t.trousers, [
    { y: 0.74, cx: 0, cz: 0.004, w: 0.275, d: 0.2 },
    { y: 0.83, cx: 0, cz: 0, w: 0.34, d: 0.225 },
    { y: 0.94, cx: 0, cz: 0, w: 0.335, d: 0.225 },
  ], { sides: 8, phase: Math.PI / 8, caps: 'bottom', ao: 0.06 });
}

const ARM_RINGS = (t, sleeve, elbow, cuff) => [
  { y: 1.438, cx: 0.226, cz: 0, w: 0.1, d: 0.12, tint: sleeve },
  { y: 1.41, cx: 0.238, cz: 0, w: 0.15, d: 0.16, tint: sleeve },
  { y: 1.28, cx: 0.241, cz: -0.002, w: 0.127, d: 0.146, tint: sleeve },
  { y: 1.15, cx: 0.248, cz: -0.012, w: 0.114, d: 0.13, tint: elbow },
  { y: 1.09, cx: 0.25, cz: -0.02, w: 0.112, d: 0.126, tint: sleeve },
  { y: 0.955, cx: 0.256, cz: -0.032, w: 0.102, d: 0.116, tint: sleeve },
  { y: 0.945, cx: 0.257, cz: -0.034, w: 0.11, d: 0.122, tint: cuff },
  { y: 0.9, cx: 0.26, cz: -0.04, w: 0.108, d: 0.12, tint: t.skin },
  { y: 0.88, cx: 0.262, cz: -0.048, w: 0.086, d: 0.1, tint: t.skin },
  { y: 0.8, cx: 0.264, cz: -0.06, w: 0.082, d: 0.092, tint: t.skin },
];

const LEG_RINGS = (t, bootCuff) => [
  { y: 0.88, cx: 0.1, cz: 0, w: 0.172, d: 0.205, tint: t.trousers },
  { y: 0.66, cx: 0.102, cz: 0, w: 0.166, d: 0.196, tint: t.trousers },
  { y: 0.46, cx: 0.104, cz: -0.004, w: 0.14, d: 0.166, tint: t.trousers },
  { y: 0.405, cx: 0.105, cz: -0.012, w: 0.136, d: 0.17, tint: t.trousers },
  { y: 0.33, cx: 0.105, cz: 0.012, w: 0.124, d: 0.15, tint: t.trousers },
  { y: 0.255, cx: 0.105, cz: 0.012, w: 0.112, d: 0.134, tint: t.boots },
  { y: 0.235, cx: 0.105, cz: 0.01, w: 0.13, d: 0.152, tint: bootCuff },
  { y: 0.205, cx: 0.105, cz: 0.01, w: 0.13, d: 0.152, tint: t.boots },
  { y: 0.1, cx: 0.105, cz: 0.004, w: 0.118, d: 0.148, tint: t.boots },
  { y: 0.045, cx: 0.105, cz: -0.004, w: 0.114, d: 0.15, tint: SOLE },
  { y: 0.015, cx: 0.105, cz: -0.006, w: 0.114, d: 0.15, tint: SOLE },
];

/**
 * What the three share: a slim adult build. Arms and legs are one skin each from shoulder to hand and hip to boot.
 * @param {{skin, trousers, boots, sleeve, torso, brow, cuff?, elbow?, bootCuff?}} t
 * @param {{torso?: object}} opts  torso: arguments for addTorso ({ profile, ... }); omitted: no torso (a long coat covers it)
 */
export function addBody(t, part, { torso = null } = {}) {
  const cuff = t.cuff ?? shade(t.sleeve, 0.72);
  const elbow = t.elbow ?? t.sleeve;
  const bootCuff = t.bootCuff ?? shade(t.boots, 1.45);
  addPelvis(t, part);
  if (torso) addTorso(part, t.torso, torso.profile ?? TORSO_PROFILE, torso);
  addNeck(t, part);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    const mirror = rings => rings.map(r => ({ ...r, cx: side * r.cx }));
    loft(part, arm, t.sleeve, mirror(ARM_RINGS(t, t.sleeve, elbow, cuff)), { sides: 6, phase: Math.PI / 6, caps: 'both', ao: 0.05 });
    loft(part, leg, t.trousers, mirror(LEG_RINGS(t, bootCuff)), { sides: 6, phase: Math.PI / 6, caps: 'bottom', ao: 0.06 });
    // Toe: a wedge in front of the boot.
    part(leg, t.boots, side * 0.105, 0.045, -0.085, 0.116, 0.09, 0.15, 0.75, 0, { sides: 4, caps: 'both', flat: true, ao: 0.1 });
  }
}
