import * as THREE from 'three';
import { STANDARD_MODELS } from '../views/weapons/models/standardModels.js';
import { loadWeaponStyle } from '../views/weapons/models/loadWeaponStyle.js';
import { PickupModelLibrary } from '../views/pickups/PickupModelLibrary.js';

/**
 * The look of something thrown while it is in the air: the same model the hand held, a little larger
 * so that it can be followed against a dark level. EffectViews asks for one object per thrown thing
 * and gets it at once; the model is put inside as soon as it is built (it is built once per kind and
 * shared, see PickupModelLibrary), which `preload` gets out of the way before the first throw.
 */
export class ThrownModels {
  /** Parts of the held model that stay behind in the hand, by weapon id: the grenade flies without its pin. */
  static leftBehind = Object.freeze({ grenade: ['pin'] });

  /**
   * @param {object} [options]
   * @param {number} [options.scale]  size against the held model
   * @param {PickupModelLibrary} [options.library]  where the shared models come from
   */
  constructor({ scale = 1.8, library = ThrownModels.library() } = {}) {
    this.scale = scale;
    this.library = library;
  }

  /** One template per weapon id: the held model, the bottle's flame and all, around its own middle. */
  static library() {
    return new PickupModelLibrary(async id => {
      const style = await loadWeaponStyle();
      const model = await STANDARD_MODELS[id]({ modelsUrl: 'assets/models/', surface: style.viewmodel.surface, colors: style._assets?.colors });
      const geometries = new Set();
      const materials = new Set();
      model.root.traverse(node => {
        if (!node.isMesh) return;
        geometries.add(node.geometry);
        materials.add(node.material);
        node.frustumCulled = true;
      });
      for (const part of ThrownModels.leftBehind[id] ?? []) model.root.remove(model.nodes.get(part));
      const middle = new THREE.Box3().setFromObject(model.root).getCenter(new THREE.Vector3());
      model.root.position.sub(middle);
      return { root: model.root, geometries, materials };
    }, ({ geometries, materials }) => {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    });
  }

  /** Builds the models now, so the first throw does not wait for them. */
  preload(ids) {
    for (const id of ids) this.library.get(id).catch(() => {});
    return this;
  }

  /** @returns {(effect: object) => THREE.Object3D}  an EffectViews factory for the weapon `id` */
  factory(id) {
    return () => {
      const thrown = new THREE.Group();
      thrown.scale.setScalar(this.scale);
      this.library.get(id).then(template => {
        if (template) thrown.add(template.root.clone());
      }, () => {});
      return thrown;
    };
  }

  dispose() {
    this.library.dispose();
  }
}
