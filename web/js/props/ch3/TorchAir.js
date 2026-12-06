import * as THREE from 'three';
import { Palette } from '../../Palette.js';
import { glowSpec, animate } from './Shared.js';

/** Dust drifting in the torch beam. */
export class TorchAir {
  /**
   * Dust in the torch beam. A prop builder is never told about the camera, so this adds a mesh that
   * draws nothing: Three.js calls its onBeforeRender with the camera every frame, and that is where
   * the haze is moved in front of the torch and the specks are told where the beam is.
   * The specks are everywhere in the room but only light up inside the beam.
   */
  static create(factory) {
    const air = new THREE.Group();
    air.name = 'ch3:torch-air';
    const state = { time: 0 };
    animate(factory, (time) => { state.time = time; });
    const spec = glowSpec(factory, 'ch3Torch');
    const color = Palette.color(spec.color).multiplyScalar(spec.intensity);

    const SPECKS = 1100;
    const BOX = 22;
    const positions = new Float32Array(SPECKS * 3);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < SPECKS; i++) {
      positions[i * 3] = (rnd() - 0.5) * BOX;
      positions[i * 3 + 1] = rnd() * 3.1;
      positions[i * 3 + 2] = (rnd() - 0.5) * BOX;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uBeam: { value: 0 }, uColor: { value: color.clone() }, uEye: { value: new THREE.Vector3() }, uBox: { value: BOX } },
      vertexShader: [
        'uniform float uTime; uniform vec3 uEye; uniform float uBox;',
        'varying float vLit;',
        'void main() {',
        '  vec3 p = position;',
        '  p.x += sin( uTime * 0.13 + position.y * 3.1 ) * 0.25;',
        '  p.y += sin( uTime * 0.11 + position.x * 2.3 ) * 0.15 - uTime * 0.012;',
        '  p.z += cos( uTime * 0.12 + position.y * 2.7 ) * 0.25;',
        '  p.xz = mod( p.xz - uEye.xz + uBox * 0.5, uBox ) - uBox * 0.5 + uEye.xz;',
        '  p.y = mod( p.y, 3.1 );',
        '  vec4 mv = viewMatrix * vec4( p, 1.0 );',
        '  float dist = -mv.z;',
        '  float along = dot( normalize( mv.xyz ), vec3( 0.0, 0.0, -1.0 ) );',
        '  vLit = smoothstep( 0.948, 0.985, along ) * smoothstep( 11.0, 1.5, dist ) * step( 0.35, dist );',
        '  gl_PointSize = clamp( 14.0 / max( dist, 0.35 ), 1.0, 3.5 );',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; uniform float uBeam;',
        'varying float vLit;',
        'void main() {',
        '  float round = smoothstep( 0.5, 0.1, length( gl_PointCoord - 0.5 ) );',
        '  gl_FragColor = vec4( uColor * 0.4 * vLit * uBeam * round, 1.0 );',
        '}',
      ].join('\n'),
    });
    material.name = 'ch3:dust-in-beam';
    const specks = new THREE.Points(geometry, material);
    specks.frustumCulled = false;
    specks.userData.dynamic = true;
    specks.renderOrder = 21;
    air.add(specks);

    const driver = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
    );
    driver.frustumCulled = false;
    driver.userData.dynamic = true;
    driver.renderOrder = -100;
    driver.onBeforeRender = (renderer, scene, camera) => {
      let torch = null;
      for (const child of camera.children) if (child.isSpotLight) torch = child;
      material.uniforms.uTime.value = state.time;
      material.uniforms.uBeam.value = torch && torch.intensity > 0 ? 1 : 0;
      material.uniforms.uEye.value.copy(camera.position);
    };
    air.add(driver);
    return air;
  }
}
