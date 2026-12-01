import * as THREE from 'three';
import { StaticBatcher } from '../../StaticBatcher.js';
import { STANDARD_MODELS } from '../../weapons/models/standardModels.js';
import { loadWeaponStyle } from '../../weapons/models/loadWeaponStyle.js';
import { PickupModelLibrary } from './PickupModelLibrary.js';

const SIDE = [0, 0, Math.PI / 2];
const LENGTHWISE = [Math.PI / 2, 0, 0];
const REST_ROTATIONS = Object.freeze({
  grenade: LENGTHWISE,
  molotov: LENGTHWISE,
  adrenaline: LENGTHWISE,
  bandage: [0, 0, 0],
});

export function standardPickupModels() {
  return new PickupModelLibrary(async id => {
    if (!Object.hasOwn(STANDARD_MODELS, id)) return null;
    const style = await loadWeaponStyle();
    const model = await STANDARD_MODELS[id]({
      modelsUrl: 'assets/models/',
      surface: style.viewmodel.surface,
      colors: style._assets?.colors,
    });
    const geometries = new Set();
    const materials = new Set();
    model.root.traverse(node => {
      if (!node.isMesh) return;
      geometries.add(node.geometry);
      materials.add(node.material);
      node.frustumCulled = true;
      // Keep the bottle's transparent pieces independently sortable.
      if (node.material.transparent) node.userData.dynamic = true;
    });
    model.root.remove(model.nodes.get('flame'));
    StaticBatcher.merge(model.root);
    model.root.traverse(node => {
      if (node.isMesh) geometries.add(node.geometry);
    });
    model.root.rotation.set(...(REST_ROTATIONS[id] ?? SIDE));
    const bounds = new THREE.Box3().setFromObject(model.root);
    return { root: model.root, bounds, geometries, materials };
  }, ({ geometries, materials }) => {
    for (const geometry of geometries) geometry.dispose();
    const textures = new Set();
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
  });
}
