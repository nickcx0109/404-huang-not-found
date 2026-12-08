import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { CommonProps } from '../CommonProps.js';
import { lightCone, mistTexture } from '../ch1/Weather.js';

// Atmosphere of chapter 2: the plaza is defended at night against zombies that come down three
// streets, and a zombie 20 m away in the dark is a grey shape on grey fog. So the light is put
// *behind* them: street lamps that still burn stand in cones of lit fog, the far end of each
// street glows with something burning out of sight, and low mist drifts across the ground.
// Everything here is drawn, not cast: no real lights, so the three turning beacons keep the budget.

/** Settings of a glow in the palette (greybox.<key>: { color, intensity, ... }), or a dim fallback. */
function glowSpec(factory, key) {
  const spec = factory.greybox[key];
  return spec && typeof spec.color === 'string' ? spec : { color: '#8a8f96', intensity: 0.6 };
}

const caches = new WeakMap();

/** One object per PropFactory and name: materials and textures shared by every prop of the level. */
function shared(factory, name, make) {
  let cache = caches.get(factory);
  if (!cache) {
    cache = new Map();
    caches.set(factory, cache);
  }
  if (!cache.has(name)) cache.set(name, make());
  return cache.get(name);
}

/** A round glow fading to nothing at its rim. */
function softDisc() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 63);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  return texture;
}

/** Additive, unlit, never written to depth: light standing in the air or lying on the ground. */
function lightMaterial(texture, color, name) {
  const material = new THREE.MeshBasicMaterial({
    map: texture, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide, fog: false,
  });
  material.name = name;
  return material;
}

/** A sodium lamp near the end of its life: mostly steady, with a short dip now and then. */
const stutter = (time) => {
  const beat = (time * 0.37) % 1;
  return beat > 0.9 ? 0.25 + 0.5 * Math.abs(Math.sin(time * 41)) : 1;
};

export class Atmosphere {
  /**
   * A street lamp that still burns: the dead lamp, plus a glowing lens under its head, a cone
   * of lit fog down to the road and a pool of light on it. A lamp whose rotY is not a multiple
   * of 90 is one of the corner lamps; those stutter.
   */
  static litStreetLamp(ctx) {
    const { factory, size, prop } = ctx;
    const lamp = CommonProps.streetLamp(ctx);
    const failing = Math.abs(prop.rotY) % 90 !== 0;
    const spec = glowSpec(factory, 'ch2Sodium');
    const base = Palette.color(spec.color);
    const key = failing ? 'failing' : 'steady';
    const parts = shared(factory, 'lamp:' + key, () => {
      const lens = new THREE.MeshBasicMaterial({ color: base.clone().multiplyScalar(spec.intensity) });
      lens.name = 'ch2:lamp-lens:' + key;
      const pool = lightMaterial(shared(factory, 'disc', softDisc), base.clone().multiplyScalar(spec.pool ?? 0.2), 'ch2:lamp-pool:' + key);
      const levels = [];
      if (failing) {
        const lensColor = lens.color.clone();
        const poolColor = pool.color.clone();
        factory.emitters.addAnimation((time) => {
          const level = stutter(time);
          lens.color.copy(lensColor).multiplyScalar(level);
          pool.color.copy(poolColor).multiplyScalar(level);
          levels.forEach(({ material, color }) => material.color.copy(color).multiplyScalar(level));
        });
      }
      return { lens, pool, levels };
    });
    const headY = size.h - 0.2;
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.5), parts.lens);
    lens.position.set(0, headY - 0.015, -1.4);
    lamp.add(lens);

    const cone = lightCone(base, headY, spec.spread ?? 3.2, spec.beam ?? 0.1);
    cone.material.fog = false;
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, headY - 0.03, -1.4);
    if (failing) parts.levels.push({ material: cone.material, color: cone.material.color.clone() });
    lamp.add(cone);

    const pool = new THREE.Mesh(new THREE.CircleGeometry((spec.spread ?? 3.2) * 1.5, 20), parts.pool);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.03, -1.4);
    pool.renderOrder = 15;
    pool.userData.dynamic = true;
    lamp.add(pool);
    return lamp;
  }

  /**
   * A generator work light on a tripod, as the defenders put them in their sandbag emplacements:
   * a mast, a lamp head tipped down toward the front (-Z), a glowing lens and a pool of light on
   * the ground in front of it. Drawn, not cast, like the street lamps.
   */
  static workLight(ctx) {
    const { factory } = ctx;
    const spec = glowSpec(factory, 'ch2WorkLight');
    const base = Palette.color(spec.color);
    const metal = factory.material('metal');
    const rig = new THREE.Group();
    const mast = 2.5;
    [0, 2.09, 4.19].forEach((angle) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 5), metal);
      leg.position.set(Math.sin(angle) * 0.32, 0.58, Math.cos(angle) * 0.32);
      leg.rotation.set(Math.cos(angle) * 0.28, 0, -Math.sin(angle) * 0.28);
      rig.add(leg);
    });
    rig.add(factory.part(metal, 0.05, mast, 0.05, 0, 0, 0));
    const parts = shared(factory, 'work-light', () => {
      const lens = new THREE.MeshBasicMaterial({ color: base.clone().multiplyScalar(spec.intensity) });
      lens.name = 'ch2:work-light-lens';
      const pool = lightMaterial(shared(factory, 'disc', softDisc), base.clone().multiplyScalar(spec.pool ?? 0.2), 'ch2:work-light-pool');
      return { lens, pool };
    });
    const head = new THREE.Group();
    head.position.set(0, mast, 0);
    head.rotation.x = -0.75;
    head.add(factory.part(factory.material('tire'), 0.46, 0.3, 0.16, 0, -0.15, 0));
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.02), parts.lens);
    lens.position.set(0, 0, -0.09);
    head.add(lens);
    // The lamps stand in the emplacements, right beside the defenders, where a cone of lit air
    // would fill their view: the beam is drawn only when the palette asks for one ("beam" > 0).
    if ((spec.beam ?? 0) > 0) {
      const cone = lightCone(base, mast + 0.9, spec.spread ?? 2.4, spec.beam);
      cone.material.fog = false;
      cone.position.set(0, 0, -0.1);
      head.add(cone);
    }
    rig.add(head);
    const pool = new THREE.Mesh(new THREE.CircleGeometry((spec.spread ?? 2.4) * 1.3, 20), parts.pool);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.03, -2.4);
    pool.renderOrder = 15;
    pool.userData.dynamic = true;
    rig.add(pool);
    return rig;
  }

  /**
   * Something burning beyond the end of a street: a wide, low glow standing across it, so
   * whatever walks toward the plaza is a dark shape against it. `size` is [width, height, -].
   */
  static farGlow(ctx) {
    const { factory, size } = ctx;
    const spec = glowSpec(factory, 'ch2FarGlow');
    const material = shared(factory, 'far-glow', () => {
      const made = lightMaterial(shared(factory, 'disc', softDisc), Palette.color(spec.color).multiplyScalar(spec.intensity), 'ch2:far-glow');
      const color = made.color.clone();
      // A slow breathing, like fire seen through smoke.
      factory.emitters.addAnimation((time) => made.color.copy(color).multiplyScalar(0.82 + 0.18 * Math.sin(time * 0.9) * Math.sin(time * 2.3 + 1)));
      return made;
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(size.w, size.h * 2), material);
    // Centred on the ground: the lower half of the disc is under the road, the top fades into the sky.
    glow.renderOrder = 5;
    glow.userData.dynamic = true;
    const group = new THREE.Group();
    group.add(glow);
    return group;
  }

  /**
   * Low mist over the whole plaza: three sheets between ankle and knee, each drifting its own
   * way. `size` is [width, -, depth] of the ground it covers.
   */
  static groundMist(ctx) {
    const { factory, size } = ctx;
    const mist = new THREE.Group();
    const color = Palette.color(typeof factory.greybox.ch2Mist === 'string' ? factory.greybox.ch2Mist : '#566472');
    for (let i = 0; i < 3; i++) {
      const texture = new THREE.CanvasTexture(mistTexture());
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      const scale = 30 + i * 11;
      texture.repeat.set(size.w / scale, size.d / scale);
      const material = new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, opacity: 0.2 - i * 0.04, depthWrite: false });
      material.name = 'ch2:mist';
      const geometry = new THREE.PlaneGeometry(size.w, size.d);
      geometry.rotateX(-Math.PI / 2);
      const sheet = new THREE.Mesh(geometry, material);
      sheet.position.y = 0.16 + i * 0.2;
      sheet.renderOrder = 12 + i;
      sheet.userData.dynamic = true;
      const angle = i * 2.1 + 0.6;
      const driftX = Math.cos(angle) * (0.012 + i * 0.004);
      const driftZ = Math.sin(angle) * (0.012 + i * 0.004);
      factory.emitters.addAnimation((time) => texture.offset.set(driftX * time, driftZ * time));
      mist.add(sheet);
    }
    return mist;
  }
}
