import * as THREE from 'three';
import { EffectViews } from '../EffectViews.js';
import { VfxManager } from './VfxManager.js';
import { VfxBridge } from './VfxBridge.js';
import { VfxResources, VFX_FACTORIES } from './VfxResources.js';

/** Soft round light spot (white, fades to clear) used for the glow around a fire bottle in flight. */
function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * EffectViews with the new fire area and explosion looks. Everything else (thrown models, acid, ...) is the base
 * class unchanged; only the burning ground and the grenade / fuel flash are drawn by the VFX modules.
 * (EffectViews never imports this file, so there is no import cycle.)
 */
export class VfxEffectViews extends EffectViews {
  static standard(scene, ctx, events, renderer, camera) {
    const views = super.standard(scene, ctx, events);
    // No native fire mesh: update() skips effect kinds without a factory, so the VFX fire is the only fire visual.
    views.factories.delete('fire');
    const nativeBottle = views.factories.get('molotov');
    if (nativeBottle) {
      const texture = makeGlowTexture();
      const material = new THREE.SpriteMaterial({ map: texture, color: '#ff8a2a', transparent: true, opacity: 0.85,
        depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
      views._bottleGlow = { texture, material };
      views._bottles = new Set();
      views.factories.set('molotov', effect => {
        const bottle = nativeBottle(effect);
        const group = new THREE.Group();
        group.add(bottle);
        views._trackBottle(group, bottle);
        const glow = new THREE.Sprite(material);
        glow.scale.setScalar(0.85);
        group.add(glow);
        return group;
      });
    }
    views.vfx = new VfxManager({ THREE, scene });
    views.resources = new VfxResources(THREE);
    views.bridge = new VfxBridge({ manager: views.vfx, context: ctx, events,
      resources: views.resources, factories: VFX_FACTORIES });
    if (renderer && camera) views.resources.prepare(renderer, scene, camera);
    return views;
  }

  /**
   * Fog exemption for a bottle in flight, on private material copies only (the game's shared materials stay as they
   * are). The native bottle may be one mesh or a group whose model arrives later, so `_scanBottle` runs every frame
   * but only touches meshes it has not seen; nothing is allocated for a bottle that has already been handled.
   */
  _trackBottle(wrapper, bottle) {
    const entry = { wrapper, bottle, seen: new WeakSet(), clones: new Map() };
    this._bottles.add(entry);
    this._scanBottle(entry, bottle);
  }

  _scanBottle(entry, node) {
    if (node.material && !entry.seen.has(node)) {
      entry.seen.add(node);
      const own = original => {
        if (!original?.fog) return original;
        let clone = entry.clones.get(original);
        if (!clone) {
          clone = original.clone();
          clone.fog = false;
          clone.needsUpdate = true;
          entry.clones.set(original, clone);
        }
        return clone;
      };
      node.material = Array.isArray(node.material) ? node.material.map(own) : own(node.material);
    }
    const children = node.children;
    if (children) for (let i = 0; i < children.length; i++) this._scanBottle(entry, children[i]);
  }

  _releaseBottle(entry) {
    for (const clone of entry.clones.values()) clone.dispose();
    entry.clones.clear();
    this._bottles.delete(entry);
  }

  update(dt) {
    super.update(dt);
    if (this._bottles) {
      for (const entry of this._bottles) {
        // The game removes a finished bottle from the scene: free its private materials then.
        if (entry.wrapper.parent === null && entry.added) this._releaseBottle(entry);
        else { if (entry.wrapper.parent) entry.added = true; this._scanBottle(entry, entry.bottle); }
      }
    }
    this.bridge?.update(dt);
    this.vfx?.update(dt);
  }

  /** Grenade and fuel blasts have their own VFX; every other explosion keeps the native flash. */
  _flash(detail) {
    if (detail?.kind === 'grenade' || detail?.kind === 'fuel') return;
    super._flash(detail);
  }

  dispose() {
    // The bridge releases active effects before their pooled resources are destroyed.
    try { super.dispose(); } finally {
      if (this._bottles) for (const entry of [...this._bottles]) this._releaseBottle(entry);
      this._bottleGlow?.texture.dispose();
      this._bottleGlow?.material.dispose();
      try { this.bridge?.dispose(); } finally { this.resources?.dispose(); }
    }
  }
}

