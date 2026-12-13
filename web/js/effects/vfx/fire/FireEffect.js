import { buildLayout } from './layout.js';
import { ground, flame, smoke, spark } from './shaders.js';

class FireEffect {
  #elapsed = 0;
  #disposed = false;
  #volume;
  #resources;
  #poolKey;
  #duration;

  constructor(THREE, scene, position, radius, duration, quality, resources) {
    this.#duration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    if (!this.#duration || !Number.isFinite(radius) || radius <= 0) {
      this.#disposed = true;
      return;
    }
    const layout = buildLayout(quality);
    this.#resources = resources;
    this.#poolKey = `fire:${layout.flame.patch.length}`;
    const create = () => new FireVolume(THREE, layout);
    this.#volume = resources?.take(this.#poolKey, create) ?? create();
    this.#volume.mount(scene, position, radius, this.#duration, layout);
  }

  update(dt) {
    if (this.#disposed) return false;
    if (Number.isFinite(dt) && dt > 0) {
      this.#elapsed = Math.min(this.#elapsed + dt, this.#duration);
    }
    this.#volume.uniforms.uPhase.value = this.#elapsed / this.#duration;
    if (this.#elapsed < this.#duration) return true;
    this.dispose();
    return false;
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#volume.unmount();
    if (this.#resources) this.#resources.release(this.#poolKey, this.#volume);
    else this.#volume.dispose();
    this.#volume = null;
  }
}

/** GPU resources shared by successive fires of the same quality, with a fresh layout on each ignition. */
class FireVolume {
  constructor(THREE, layout) {
    this.root = new THREE.Group();
    this.root.name = 'Fire / ground and airborne layers';
    this.uniforms = {
      uPhase: { value: 0 },
      uSeconds: { value: 0 },
      uRadius: { value: 0 },
      uHeight: { value: 0 },
      uLift: { value: 0 },
      uFlow: { value: new THREE.Vector2() },
    };

    const addLayer = (name, shaders, key, order, options = {}) => {
      const geometry = makeGeometry(THREE, layout[key]);
      const material = new THREE.ShaderMaterial({
        name,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.uniforms },
        vertexShader: shaders.vertex,
        fragmentShader: shaders.fragment,
        defines: layout.detail ? { FIRE_DETAIL: 1 } : {},
        transparent: true,
        depthWrite: false,
        fog: true,
        ...options,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.renderOrder = order;
      mesh.userData.layoutKey = key;
      this.root.add(mesh);
    };

    addLayer('Fire / scorched ground and embers', ground, 'ground', 2, {
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    addLayer('Fire / drifting smoke', smoke, 'smoke', 3);
    addLayer('Fire / flame ribbons', flame, 'flame', 4);
    addLayer('Fire / flying embers', spark, 'spark', 5, { blending: THREE.AdditiveBlending });
  }

  mount(scene, position, radius, duration, layout) {
    const height = Math.min(radius, 3.5);
    const u = this.uniforms;
    u.uPhase.value = 0;
    u.uSeconds.value = duration;
    u.uRadius.value = radius;
    u.uHeight.value = height;
    u.uLift.value = Math.min(radius * 0.025, 0.016);
    u.uFlow.value.set(layout.flowX, layout.flowZ);
    for (const mesh of this.root.children) {
      const { geometry } = mesh;
      const { patch, style } = layout[mesh.userData.layoutKey];
      geometry.attributes.aPatch.set(patch).needsUpdate = true;
      geometry.attributes.aStyle.set(style).needsUpdate = true;
      geometry.boundingSphere.center.y = 0.45 * height;
      geometry.boundingSphere.radius = radius + 1.55 * height;
    }
    this.root.position.set(position.x, 0, position.z);
    scene.attach(this.root);
  }

  unmount() { this.root.parent?.remove(this.root); }

  dispose() {
    for (const mesh of this.root.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.root.clear();
  }
}

function makeGeometry(THREE, instances) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0,  1, -1, 0,  1, 1, 0,  -1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aPatch', new THREE.InstancedBufferAttribute(new Float32Array(instances.patch.length), 4)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(instances.style.length), 4)
    .setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount = instances.patch.length / 4;
  // The shader expands the unit quad into world-sized, moving billboards.
  geometry.boundingSphere = new THREE.Sphere();
  return geometry;
}

export { FireEffect };
