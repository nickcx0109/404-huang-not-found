import { createEffect as fire } from './Fire.js';
import { createEffect as grenade } from './Grenade.js';
import { createEffect as fuel } from './Fuel.js';
import { createPuffAtlas } from './burst/textures.js';

export const VFX_FACTORIES = Object.freeze({ fire, grenade, fuel });

// Three players can each contribute an overlapping effect. Both explosion types share some buffer sizes.
const PREPARED_PER_KIND = 3;
const FREE_PER_KEY = 2 * PREPARED_PER_KIND;

/** Owns reusable effect geometry and materials for one set of effect views. */
export class VfxResources {
  constructor(THREE) {
    this.THREE = THREE;
    this.free = new Map();
    this.texture = null;
  }

  get atlas() { return this.texture ??= createPuffAtlas(this.THREE); }

  take(key, create) {
    return this.free.get(key)?.pop() ?? create();
  }

  release(key, resource) {
    let free = this.free.get(key);
    if (!free) this.free.set(key, free = []);
    if (free.length < FREE_PER_KEY) free.push(resource);
    else resource.dispose();
  }

  /** During view setup, put every shader, buffer and the puff atlas through the real renderer. */
  prepare(renderer, scene, camera) {
    const THREE = this.THREE;
    const warmScene = new THREE.Scene();
    warmScene.fog = scene.fog;
    const warmCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 20);
    warmCamera.position.set(0, 2, 4);
    warmCamera.lookAt(0, 0, 0);
    warmCamera.layers.mask = camera.layers.mask;
    warmCamera.layers.enable(0);
    // r128 includes the light/shadow counts in shader cache keys, including for ShaderMaterial.
    scene.traverseVisible(object => {
      if (object.isLight && object.layers.test(camera.layers)) warmScene.add(object.clone(false));
    });
    const position = new THREE.Vector3();
    const effects = [];
    const target = new THREE.WebGLRenderTarget(1, 1);
    const previousTarget = renderer.getRenderTarget();
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    try {
      for (const create of Object.values(VFX_FACTORIES)) {
        for (let index = 0; index < PREPARED_PER_KIND; index++) {
          effects.push(create({ THREE, scene: warmScene, position, resources: this }));
        }
      }
      warmScene.traverse(object => {
        if (!object.isMesh) return;
        object.visible = true;
        if (object.geometry.instanceCount === 0) object.geometry.instanceCount = 1;
      });
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(warmScene, warmCamera);
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
      target.dispose();
      for (const effect of effects) effect.dispose();
    }
  }

  dispose() {
    for (const free of this.free.values()) for (const resource of free) resource.dispose();
    this.free.clear();
    this.texture?.dispose();
    this.texture = null;
  }
}
