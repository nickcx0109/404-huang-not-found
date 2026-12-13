// burst/GroundDecal.js — a flat quad on the ground drawn by a procedural noise shader (no texture):
//   mode 'scorch': irregular blast scar with spiky edge, plus optional pulsing ember glow on it
//   mode 'ring'  : an expanding, broken dust shockwave ring
// Premultiplied output like ParticleLayer, depth-tested, never writes depth.

import { fogUniforms, applyFog, FOG_FRAG_PARS } from './fog.js';

const VERT = `
varying vec2 vP;
varying float vDepth;
void main() {
  vP = position.xz;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform float uMode;
uniform float uA;
uniform float uRing;
uniform float uWidth;
uniform float uGlow;
uniform float uSeed;
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uGlowColor;
${FOG_FRAG_PARS}
varying vec2 vP;
varying float vDepth;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.9375;
}
void main() {
  vec2 p = vP;
  float r = length(p);
  vec3 rgb; float alpha;
  if (uMode < 0.5) {
    float spike = fbm(normalize(p + 1e-5) * 1.7 + uSeed);
    float n = fbm(p * 2.6 + uSeed);
    float rr = r * (0.7 + 0.6 * spike) + (n - 0.5) * 0.5;
    float body = 1.0 - smoothstep(0.16, 0.9, rr);
    float soot = body * (0.55 + 0.45 * fbm(p * 7.0 + uSeed * 2.0));
    float a = soot * uA;
    float g = smoothstep(0.5, 0.88, fbm(p * 5.5 + uSeed + 3.0)) * (1.0 - smoothstep(0.1, 0.8, rr));
    g *= (0.65 + 0.35 * sin(uTime * 7.0 + fbm(p * 3.0) * 12.0)) * uGlow;
    rgb = uColor * a + uGlowColor * g;
    alpha = a;
  } else {
    // wobble the front per direction and radius so the shockwave is a ragged ring, not a clean circle
    float d = r - uRing + (fbm(vec2(atan(p.y, p.x) * 1.6, r * 2.5) + uSeed) - 0.5) * 0.5 * max(uRing, 0.25);
    float band = smoothstep(-uWidth, 0.0, d) * (1.0 - smoothstep(0.0, uWidth * 0.25, d));
    float billow = 0.4 + 0.95 * fbm(p * 5.0 + uSeed);
    float a = clamp(band * billow, 0.0, 1.0) * uA * (1.0 - smoothstep(0.85, 1.0, r));
    rgb = uColor * a;
    alpha = a;
  }
  float f = fogAmount(vDepth);
  rgb = mix(rgb, uFogColor * alpha, f);
  gl_FragColor = vec4(rgb, alpha);
}`;

export class GroundDecal {
  constructor(THREE) {
    this.geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMode: { value: 0 }, uA: { value: 0 }, uRing: { value: 0 },
        uWidth: { value: 0.2 }, uGlow: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 },
        uColor: { value: new THREE.Vector3() }, uGlowColor: { value: new THREE.Vector3() },
        ...fogUniforms(THREE),
      },
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (renderer, scn) => {
      applyFog(this.material, scn);
      this.material.uniformsNeedUpdate = true;
    };
    this._disposed = false;
  }

  mount(scene, { mode, x, y, z, halfSize, color, glowColor = [1.2, 0.45, 0.12],
    renderOrder = 5, seed = Math.random() * 100 }) {
    const u = this.material.uniforms;
    u.uMode.value = mode === 'ring' ? 1 : 0;
    u.uSeed.value = seed;
    u.uColor.value.set(...color);
    u.uGlowColor.value.set(...glowColor);
    this.set({ alpha: 0, glow: 0, ring: 0, width: 0.2, time: 0 });
    this.mesh.name = `burst-decal-${mode}`;
    this.mesh.position.set(x, y + 0.02, z);
    this.mesh.scale.set(halfSize, 1, halfSize);
    this.mesh.renderOrder = renderOrder;
    scene.add(this.mesh);
  }

  /** Sets alpha (0 hides the quad), and optionally ring radius/width (0..1) or ember glow. */
  set({ alpha, ring, width, glow, time }) {
    const u = this.material.uniforms;
    if (alpha !== undefined) u.uA.value = alpha;
    if (ring !== undefined) u.uRing.value = ring;
    if (width !== undefined) u.uWidth.value = width;
    if (glow !== undefined) u.uGlow.value = glow;
    if (time !== undefined) u.uTime.value = time;
    this.mesh.visible = u.uA.value > 0.002 || u.uGlow.value > 0.002;
  }

  unmount() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.visible = false;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.unmount();
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.onBeforeRender = () => {};
  }
}
