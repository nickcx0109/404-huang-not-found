const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const PROFILES = {
  high: { banks: 10, accents: 2, smoke: 15, sparks: 44, detail: true },
  medium: { banks: 8, accents: 1, smoke: 8, sparks: 27, detail: true },
  low: { banks: 6, accents: 1, smoke: 4, sparks: 14, detail: false },
};

function batch() {
  return { patch: [], style: [] };
}

export function buildLayout(quality, random = Math.random) {
  const profile = Object.hasOwn(PROFILES, quality) ? PROFILES[quality] : PROFILES.high;
  const ground = batch();
  const flame = batch();
  const smoke = batch();
  const spark = batch();
  const spots = [];
  const spin = random() * TAU;

  for (let i = 0; i < profile.banks; i += 1) {
    const azimuth = spin + i * GOLDEN_ANGLE + (random() - 0.5) * 0.65;
    const distance = i === 0 ? 0 : Math.sqrt((i - 0.46) / (profile.banks - 0.46)) * (0.68 + random() * 0.15);
    const x = Math.cos(azimuth) * distance;
    const z = Math.sin(azimuth) * distance * (0.83 + 0.17 * Math.sin(azimuth + spin));
    const delay = i === 0 ? 0 : 0.22 + distance * 0.7 + 0.13 * random();
    const seed = random() * 19;
    const size = 0.83 + 0.32 * random();
    ground.patch.push(x, z, (0.22 + random() * 0.08) * size, (0.13 + random() * 0.07) * size);
    ground.style.push(seed, delay, azimuth + 0.63 * random(), i === 0 ? 1 : 0.65 + 0.23 * random());

    // Dark, narrow trails join only some of the puddles and leave open ground between others.
    if (i > 0 && i % 2 === 1) {
      let nearest = spots[0];
      let gap = distance;
      for (const spot of spots) {
        const candidate = Math.hypot(x - spot.x, z - spot.z);
        if (candidate < gap) {
          gap = candidate;
          nearest = spot;
        }
      }
      const direction = Math.atan2(z - nearest.z, x - nearest.x);
      ground.patch.push((x + nearest.x) * 0.5, (z + nearest.z) * 0.5,
        gap * 0.49 + 0.065, 0.075 + 0.039 * random());
      ground.style.push(seed + 2.74, delay * 0.74, direction + (random() - 0.5) * 0.35, 0.42);
    }
    spots.push({ x, z, delay });

    const height = size * (0.58 - 0.29 * distance + 0.12 * random());
    flame.patch.push(x, z, size * (0.206 - 0.054 * distance), height);
    flame.style.push(seed, delay, 0.83 + random() * 0.17, 0.89 + random() * 0.42);

    for (let j = 0; j < profile.accents; j += 1) {
      const angle = azimuth + (j + 1) * 2.42;
      const offset = 0.052 + 0.060 * random();
      flame.patch.push(x + Math.cos(angle) * offset, z + Math.sin(angle) * offset,
        0.113 + random() * 0.058, height * (0.47 + random() * 0.36));
      flame.style.push(random() * 19, delay + random() * 0.21, 0.59 + random() * 0.21, 0.86 + random() * 0.63);
    }
  }

  for (let i = 0; i < profile.smoke; i += 1) {
    const spot = spots[i % spots.length];
    smoke.patch.push(spot.x * 0.92, spot.z * 0.92, 0.29 + random() * 0.19, 0.72 + random() * 0.61);
    smoke.style.push(random() * 19, spot.delay, random(), random());
  }

  for (let i = 0; i < profile.sparks; i += 1) {
    const spot = spots[i % spots.length];
    const early = i % spots.length === 0;
    spark.patch.push(spot.x, spot.z, 0.0036 + random() * 0.0048, 0.47 + random() * 0.47);
    spark.style.push(random() * 19, spot.delay, random() * (early ? 0.24 : 1), random());
  }

  const wind = spin + 0.7;
  return { ground, flame, smoke, spark, flowX: Math.cos(wind), flowZ: Math.sin(wind), detail: profile.detail };
}
