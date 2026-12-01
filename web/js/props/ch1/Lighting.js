import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { markTexture } from './Decals.js';
import { animate, wetSet } from './Shared.js';

/**
 * Settings of a warm emitter. When the level is viewed with a palette block that does not
 * define it (e.g. ?palette=blockout), it falls back to that block's accent colour, unlit.
 */
export function warmSpec(factory, key) {
  const spec = factory.greybox[key];
  if (spec && typeof spec.color === 'string') return spec;
  const accent = factory.emitters.accent;
  return { color: accent.color, intensity: accent.intensity, light: null };
}

/** Glowing materials of the warm emitters, one set per PropFactory. */
const warmMaterials = new WeakMap();

/**
 * Self-lit material for a warm emitter (palette greybox.<key>): brighter than 1, so it reads
 * through the fog and feeds the bloom. `levelAt(time)` (optional) animates its brightness.
 */
export function warmMaterial(factory, key, levelAt) {
  let cache = warmMaterials.get(factory);
  if (!cache) {
    cache = new Map();
    warmMaterials.set(factory, cache);
  }
  let material = cache.get(key);
  if (!material) {
    const spec = warmSpec(factory, key);
    const base = Palette.color(spec.color).multiplyScalar(spec.intensity);
    material = new THREE.MeshBasicMaterial({ color: base.clone() });
    material.name = 'glow:' + key;
    cache.set(key, material);
    if (levelAt) animate(factory, (time) => material.color.copy(base).multiplyScalar(levelAt(time)));
  }
  return material;
}

/** Point light of a warm emitter: reaches only a few metres. Null when the palette turns it off. */
export function warmLight(factory, key, levelAt) {
  const spec = warmSpec(factory, key);
  const cfg = spec.light;
  if (!cfg || !(cfg.intensity > 0)) return null;
  const light = new THREE.PointLight(Palette.color(spec.color), cfg.intensity, cfg.distance, cfg.decay);
  light.name = key + '-light';
  if (levelAt) animate(factory, (time) => { light.intensity = cfg.intensity * levelAt(time); });
  return light;
}

/** Colour and strength of a palette emitter, or a fallback when the palette has none. */
export function emitterColor(factory, key, fallback) {
  const spec = factory.greybox[key];
  if (spec && typeof spec.color === 'string') return Palette.color(spec.color).multiplyScalar(spec.intensity === undefined ? 1 : spec.intensity);
  return Palette.color(fallback);
}

/** Hazard lights: on for half a second, off for half a second, like a relay. */
export function blink(time) {
  return (time % 1.1) < 0.55 ? 1 : 0.02;
}

/** Additive material showing cells of the marks image in an emitter's colour: light lying on the road. */
export function glowSheetMaterial(factory, key, fallback, strength, levelAt) {
  const set = wetSet(factory);
  const id = 'glow:' + key + ':' + strength;
  if (!set.has(id)) {
    const base = emitterColor(factory, key, fallback).multiplyScalar(strength);
    const material = new THREE.MeshBasicMaterial({
      map: markTexture(), color: base.clone(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    material.name = 'ch1:' + id;
    if (levelAt) animate(factory, (time) => material.color.copy(base).multiplyScalar(levelAt(time)));
    set.set(id, material);
  }
  return set.get(id);
}

/** Self-lit surface in an emitter's colour (lamp heads, car lights); `levelAt(time)` makes it blink or stutter. */
export function lampMaterial(factory, key, fallback, levelAt) {
  const set = wetSet(factory);
  const id = 'lamp:' + key + (levelAt ? ':' + levelAt.name : '');
  if (!set.has(id)) {
    const base = emitterColor(factory, key, fallback);
    const material = new THREE.MeshBasicMaterial({ color: base.clone() });
    material.name = 'ch1:' + id;
    if (levelAt) animate(factory, (time) => material.color.copy(base).multiplyScalar(levelAt(time)));
    set.set(id, material);
  }
  return set.get(id);
}
