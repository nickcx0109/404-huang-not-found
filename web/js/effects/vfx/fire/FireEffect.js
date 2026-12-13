import { buildLayout } from './layout.js';
import { ground, flame, smoke, spark } from './shaders.js';

class FireEffect {
  #elapsed = 0;
  #disposed = false;
  #root;
  #phase;
  #duration;

  constructor(THREE, scene, position, radius, duration, quality) {
    this.#duration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    this.#phase = { value: 0 };
    this.#root = new THREE.Group();
    this.#root.name = 'Fire / ground and airborne layers';
    if (!this.#duration || !Number.isFinite(radius) || radius <= 0) {
      this.dispose();
      return;
    }

    const heightScale = Math.min(radius, 3.5);
    const layout = buildLayout(quality);
    const fireUniforms = {
      uPhase: this.#phase,
      uSeconds: { value: this.#duration },
      uRadius: { value: radius },
      uHeight: { value: heightScale },
      uLift: { value: Math.min(radius * 0.025, 0.016) },
      uFlow: { value: new THREE.Vector2(layout.flowX, layout.flowZ) },
    };

    const addLayer = (name, shaders, data, order, options = {}) => {
      const geometry = makeGeometry(THREE, data, radius, heightScale);
      const material = new THREE.ShaderMaterial({
        name,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...fireUniforms },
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
      this.#root.add(mesh);
    };

    addLayer('Fire / scorched ground and embers', ground, layout.ground, 2, {
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    addLayer('Fire / drifting smoke', smoke, layout.smoke, 3);
    addLayer('Fire / flame ribbons', flame, layout.flame, 4);
    addLayer('Fire / flying embers', spark, layout.spark, 5, { blending: THREE.AdditiveBlending });

    this.#root.position.set(position.x, 0, position.z);
    scene.attach(this.#root);
  }

  update(dt) {
    if (this.#disposed) return false;
    if (Number.isFinite(dt) && dt > 0) {
      this.#elapsed = Math.min(this.#elapsed + dt, this.#duration);
    }
    this.#phase.value = this.#elapsed / this.#duration;
    if (this.#elapsed < this.#duration) return true;
    this.dispose();
    return false;
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    const root = this.#root;
    if (root.parent) root.parent.remove(root);
    for (const mesh of root.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    root.clear();
  }
}

function makeGeometry(THREE, instances, radius, heightScale) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0,  1, -1, 0,  1, 1, 0,  -1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aPatch', new THREE.InstancedBufferAttribute(new Float32Array(instances.patch), 4));
  geometry.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(instances.style), 4));
  geometry.instanceCount = instances.patch.length / 4;
  // The shader expands the unit quad into world-sized, moving billboards.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45 * heightScale, 0), radius + 1.55 * heightScale);
  return geometry;
}

export { FireEffect };
