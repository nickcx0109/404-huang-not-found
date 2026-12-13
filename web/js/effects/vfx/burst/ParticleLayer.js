// burst/ParticleLayer.js — one draw call per layer: a fixed-capacity pool of camera-facing quads
// drawn as a single instanced mesh, simulated on the CPU (a few dozen particles per layer).
//
// Modes: 'puff' (noisy smoke/fire billboard, dissolves via an erosion threshold instead of just
// fading), 'streak' (spark stretched along its velocity), 'glow' (soft flare; variant 1 adds rays).
// Output is premultiplied: per particle `add` 1 = purely additive (fire, sparks), 0 = ordinary
// alpha blending (smoke, dust); fire cools from one to the other as it ages.

import { sampleRamp, lerp } from './core.js';
import { fogUniforms, applyFog, FOG_FRAG_PARS } from './fog.js';

const MODE = { puff: 0, streak: 1, glow: 2 };

const VERT = `
attribute vec3 aPos;
attribute vec3 aVel;
attribute vec4 aSz;   // width, height, rotation, variant
attribute vec4 aCol;  // rgb, alpha
attribute vec2 aMix;  // additive 0..1, erosion 0..1
uniform float uMode;
varying vec2 vUv;
varying vec4 vCol;
varying vec2 vMix;
varying float vVar;
varying float vDepth;
varying float vWY;
void main() {
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  vec2 corner = position.xy;
  vec2 off;
  if (uMode > 0.5 && uMode < 1.5) {
    vec2 d = (viewMatrix * vec4(aVel, 0.0)).xy;
    float l = length(d);
    d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
    off = d * corner.y * aSz.y + vec2(-d.y, d.x) * corner.x * aSz.x;
  } else {
    float c = cos(aSz.z), s = sin(aSz.z);
    vec2 q = corner * aSz.xy;
    off = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  }
  mv.xy += off;
  vWY = aPos.y + off.x * viewMatrix[1][0] + off.y * viewMatrix[1][1]; // world height of this corner
  vUv = uv; vCol = aCol; vMix = aMix; vVar = aSz.w; vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform sampler2D uMap;
uniform float uMode;
uniform float uShade;
uniform vec4 uFade; // floor, floor fade height, ceiling fade start, ceiling fade end (world y)
${FOG_FRAG_PARS}
varying vec2 vUv;
varying vec4 vCol;
varying vec2 vMix;
varying float vVar;
varying float vDepth;
varying float vWY;
void main() {
  vec3 col = vCol.rgb;
  float a;
  if (uMode < 0.5) {
    float v = floor(vVar + 0.5);
    vec2 cell = vec2(mod(v, 2.0), floor(v * 0.5));
    vec4 t = texture2D(uMap, (cell + clamp(vUv, 0.015, 0.985)) * 0.5);
    float er = vMix.y;
    a = smoothstep(er, er + 0.28, t.a) * vCol.a;
    col *= mix(1.0, 0.4 + t.r * 1.2, uShade);
  } else if (uMode < 1.5) {
    float x = abs(vUv.x - 0.5) * 2.0;
    a = (1.0 - x * x) * pow(vUv.y, 1.5) * vCol.a;
    col = mix(col, vec3(1.0, 0.97, 0.88), pow(vUv.y, 5.0) * 0.7);
  } else {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float g = exp(-r * r * 4.5);
    float rays = 0.0;
    if (vVar > 0.5) {
      float ang = atan(p.y, p.x);
      rays = (pow(abs(sin(ang * 4.0 + 1.3)), 30.0) * 0.6 + pow(abs(sin(ang * 7.0 + 0.4)), 40.0) * 0.4)
           * exp(-r * 2.2) * 0.9;
    }
    a = clamp(g + rays, 0.0, 1.0) * (1.0 - smoothstep(0.85, 1.0, r)) * vCol.a;
    col = mix(col, vec3(1.0, 0.98, 0.92), g * g * 0.55);
  }
  // soft landing on the floor and soft cap under the ceiling instead of a hard depth-cut line
  a *= smoothstep(uFade.x, uFade.x + max(uFade.y, 1e-3), vWY) * (1.0 - smoothstep(uFade.z, max(uFade.w, uFade.z + 1e-3), vWY));
  float add = vMix.x;
  float f = fogAmount(vDepth);
  col = mix(col, uFogColor, f * (1.0 - add));
  a *= 1.0 - f * add;
  gl_FragColor = vec4(col * a, a * (1.0 - add));
}`;

// per-particle simulation fields (Float32Array each)
const FIELDS = ['px', 'py', 'pz', 'vx', 'vy', 'vz', 'age', 'life', 'w0', 'w1', 'h0', 'h1', 'rot',
  'rotV', 'drag', 'grav', 'swirl', 'swirlF', 'phase', 'er0', 'er1', 'add0', 'add1', 'alpha', 'flick',
  'bounce', 'stretch', 'tint', 'variant'];

export class ParticleLayer {
  /**
   * @param opts.capacity  max live particles
   * @param opts.mode      'puff' | 'streak' | 'glow'
   * @param opts.map       puff atlas texture (puff mode)
   * @param opts.shade     0..1 how much the texture's baked lighting modulates colour
   * @param opts.lift      puff quads are kept this fraction of their height above `floorY`, so the
   *                       lower edge never slices through the ground
   * @param opts.floorFade  height above the floor over which the layer fades in (0 = off)
   * @param opts.topFade    [from, to] heights above the floor where the layer fades out (ceiling guard)
   * @param opts.sort      back-to-front sort every frame (soft alpha layers)
   */
  constructor(THREE, scene, { capacity, mode, map = null, shade = 1, lift = 0, floorY = 0,
    sort = false, renderOrder = 10, name = 'burst-layer', floorFade = 0, topFade = null }) {
    this.THREE = THREE; this.scene = scene;
    this.capacity = capacity; this.mode = mode; this.lift = lift; this.floorY = floorY;
    this.sort = sort; this.count = 0;
    for (const f of FIELDS) this[f] = new Float32Array(capacity);
    this.ramp = new Array(capacity).fill(null);
    this._c = new Float32Array(4);
    this._order = new Uint16Array(capacity);
    this._dist = new Float32Array(capacity);
    this._cam = new THREE.Vector3(0, 1e4, 0);

    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const inst = (size) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size)
      .setUsage(THREE.DynamicDrawUsage);
    this._aPos = inst(3); this._aVel = inst(3); this._aSz = inst(4); this._aCol = inst(4);
    this._aMix = inst(2);
    geo.setAttribute('aPos', this._aPos); geo.setAttribute('aVel', this._aVel);
    geo.setAttribute('aSz', this._aSz); geo.setAttribute('aCol', this._aCol);
    geo.setAttribute('aMix', this._aMix);
    geo.instanceCount = 0;
    this.geometry = geo;

    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uMode: { value: MODE[mode] }, uShade: { value: shade },
        uFade: { value: new THREE.Vector4(floorY, floorFade, topFade ? floorY + topFade[0] : 1e5, topFade ? floorY + topFade[1] : 1e5 + 1) },
        ...fogUniforms(THREE) },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = renderOrder;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (renderer, scn, camera) => {
      this._cam.setFromMatrixPosition(camera.matrixWorld);
      applyFog(this.material, scn);
      this.material.uniformsNeedUpdate = true;
    };
    scene.add(this.mesh);
    quad.dispose(); // we only borrowed its buffers; the index/attributes live on in `geo`
    this._disposed = false;
  }

  /** Adds a particle; returns its slot or -1 when the pool is full. */
  spawn(s) {
    if (this.count >= this.capacity) return -1;
    const i = this.count++;
    this.px[i] = s.x; this.py[i] = s.y; this.pz[i] = s.z;
    this.vx[i] = s.vx ?? 0; this.vy[i] = s.vy ?? 0; this.vz[i] = s.vz ?? 0;
    this.age[i] = 0; this.life[i] = Math.max(0.02, s.life ?? 1);
    this.w0[i] = s.w0 ?? 1; this.w1[i] = s.w1 ?? this.w0[i];
    this.h0[i] = s.h0 ?? this.w0[i]; this.h1[i] = s.h1 ?? this.w1[i];
    this.rot[i] = s.rot ?? 0; this.rotV[i] = s.rotV ?? 0;
    this.drag[i] = s.drag ?? 0; this.grav[i] = s.grav ?? 0;
    this.swirl[i] = s.swirl ?? 0; this.swirlF[i] = s.swirlF ?? 0.8; this.phase[i] = s.phase ?? 0;
    this.er0[i] = s.er0 ?? 0; this.er1[i] = s.er1 ?? 0;
    this.add0[i] = s.add0 ?? 0; this.add1[i] = s.add1 ?? this.add0[i];
    this.alpha[i] = s.alpha ?? 1; this.flick[i] = s.flick ?? 0;
    this.bounce[i] = s.bounce ?? 0; this.stretch[i] = s.stretch ?? 0; this.tint[i] = s.tint ?? 1;
    this.variant[i] = s.variant ?? Math.floor(Math.random() * 4);
    this.ramp[i] = s.ramp;
    return i;
  }

  _remove(i) {
    const last = --this.count;
    if (i !== last) {
      for (const f of FIELDS) this[f][i] = this[f][last];
      this.ramp[i] = this.ramp[last];
    }
    this.ramp[last] = null;
  }

  /** Advances every particle by dt seconds and refreshes the GPU buffers. */
  update(dt) {
    if (this._disposed) return;
    const floor = this.floorY + 0.03;
    for (let i = 0; i < this.count;) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this._remove(i); continue; }
      let vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
      const k = Math.exp(-this.drag[i] * dt);
      vx *= k; vy *= k; vz *= k;
      vy -= this.grav[i] * dt;
      const sw = this.swirl[i];
      if (sw !== 0) {
        const f = this.swirlF[i], ph = this.phase[i], ag = this.age[i];
        vx += Math.sin(this.py[i] * f + ag * 2.3 + ph) * sw * dt;
        vz += Math.cos(this.px[i] * f - ag * 1.9 + ph * 1.7) * sw * dt;
        vy += Math.sin(this.px[i] * f * 0.7 + this.pz[i] * f * 0.5 + ag * 3.1 + ph) * sw * 0.35 * dt;
      }
      let x = this.px[i] + vx * dt, y = this.py[i] + vy * dt, z = this.pz[i] + vz * dt;
      if (y < floor) {
        y = floor;
        const b = this.bounce[i];
        if (vy < 0) vy = b > 0 && -vy * b > 0.6 ? -vy * b : 0;
        const fr = b > 0 ? 0.72 : 0.9;
        vx *= fr; vz *= fr;
      }
      this.px[i] = x; this.py[i] = y; this.pz[i] = z;
      this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
      this.rot[i] += this.rotV[i] * dt;
      i++;
    }
    this._write();
  }

  _write() {
    const n = this.count, order = this._order;
    for (let k = 0; k < n; k++) order[k] = k;
    if (this.sort && n > 1) {
      const d = this._dist, c = this._cam;
      for (let i = 0; i < n; i++) {
        const dx = this.px[i] - c.x, dy = this.py[i] - c.y, dz = this.pz[i] - c.z;
        d[i] = dx * dx + dy * dy + dz * dz;
      }
      for (let a = 1; a < n; a++) { // insertion sort, far first
        const v = order[a], dv = d[v];
        let b = a - 1;
        while (b >= 0 && d[order[b]] < dv) { order[b + 1] = order[b]; b--; }
        order[b + 1] = v;
      }
    }
    const pos = this._aPos.array, vel = this._aVel.array, sz = this._aSz.array;
    const col = this._aCol.array, mix = this._aMix.array, c4 = this._c;
    const streak = this.mode === 'streak';
    for (let k = 0; k < n; k++) {
      const i = order[k], u = this.age[i] / this.life[i];
      const e = 1 - (1 - u) * (1 - u);
      sampleRamp(this.ramp[i], u, c4);
      let w = lerp(this.w0[i], this.w1[i], e), h = lerp(this.h0[i], this.h1[i], e);
      let y = this.py[i];
      if (streak) {
        const sp = Math.hypot(this.vx[i], this.vy[i], this.vz[i]);
        h = (h + sp * this.stretch[i]) * (1 - 0.55 * u);
        w *= 1 - 0.5 * u;
      } else if (this.lift > 0) {
        y = Math.max(y, this.floorY + h * this.lift);
      }
      let a = c4[3] * this.alpha[i];
      if (this.flick[i] > 0) {
        a *= 1 - this.flick[i] * (0.5 + 0.5 * Math.sin(this.age[i] * 38 + this.phase[i] * 9)
          * Math.sin(this.age[i] * 23.7 + this.phase[i] * 4));
      }
      const t = this.tint[i];
      pos[k * 3] = this.px[i]; pos[k * 3 + 1] = y; pos[k * 3 + 2] = this.pz[i];
      vel[k * 3] = this.vx[i]; vel[k * 3 + 1] = this.vy[i]; vel[k * 3 + 2] = this.vz[i];
      sz[k * 4] = w; sz[k * 4 + 1] = h; sz[k * 4 + 2] = this.rot[i]; sz[k * 4 + 3] = this.variant[i];
      col[k * 4] = c4[0] * t; col[k * 4 + 1] = c4[1] * t; col[k * 4 + 2] = c4[2] * t; col[k * 4 + 3] = a;
      mix[k * 2] = lerp(this.add0[i], this.add1[i], u);
      mix[k * 2 + 1] = lerp(this.er0[i], this.er1[i], u);
    }
    this._aPos.needsUpdate = this._aVel.needsUpdate = this._aSz.needsUpdate = true;
    this._aCol.needsUpdate = this._aMix.needsUpdate = true;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }

  clear() { this.count = 0; this.ramp.fill(null); this.geometry.instanceCount = 0; this.mesh.visible = false; }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.onBeforeRender = () => {};
    this.ramp.fill(null);
    this.count = 0;
  }
}
