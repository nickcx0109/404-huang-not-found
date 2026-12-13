/** Share of the scene fog density that the burning layers feel (1 = same as any other object). */
export const GLOW_FOG_SHARE = '0.45';

const vertexInputs = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <logdepthbuf_pars_vertex>
  uniform float uPhase;
  uniform float uSeconds;
  uniform float uRadius;
  uniform float uHeight;
  uniform float uLift;
  uniform vec2 uFlow;
  attribute vec4 aPatch;
  attribute vec4 aStyle;
  varying vec2 vCard;
  varying vec4 vLook;
  varying float vFar;

  float ignition(float delay) {
    return delay * min(0.32, 0.87 / uSeconds);
  }

  float rand(float seed) {
    return fract(sin(seed * 34.719) * 8349.219);
  }

  vec4 anchor(vec3 localOffset) {
    return modelMatrix * vec4(vec3(aPatch.x, 0.0, aPatch.y) * uRadius + localOffset, 1.0);
  }
`;

const project = /* glsl */ `
  gl_Position = projectionMatrix * mvPosition;
  // Perspective cameras: fade over the last 18 % of the view distance so a glowing fire does not pop out at the
  // far plane (the game pulls that plane in to where its fog has swallowed everything).
  vFar = 1.0;
  if (projectionMatrix[2][3] < -0.5) {
    float farPlane = projectionMatrix[3][2] / (projectionMatrix[2][2] + 1.0);
    vFar = 1.0 - smoothstep(0.82, 1.0, -mvPosition.z / farPlane);
  }
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
`;

const fragmentInputs = /* glsl */ `
  #include <fog_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  uniform float uPhase;
  uniform float uSeconds;
  varying vec2 vCard;
  varying vec4 vLook;
  varying float vFar;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
               mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), f.x), f.y);
  }

  // Scene fog thins things out with distance. Smoke keeps all of it; the burning layers (embers, flames, sparks)
  // give light, so they see only part of the fog's density and stay readable from across a room. Depth testing is
  // untouched, so walls and props still hide them, and the near fades live in each vertex shader.
  void paintWith(vec3 color, float alpha, float fogShare) {
    #include <logdepthbuf_fragment>
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float reach = fogDensity * fogShare * fogDepth;
        alpha *= exp(-reach * reach);
      #else
        alpha *= 1.0 - smoothstep(fogNear, mix(fogNear, fogFar, 1.0 / max(fogShare, 0.05)), fogDepth);
      #endif
    #endif
    gl_FragColor = vec4(color, alpha * vFar);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }

  void paint(vec3 color, float alpha) { paintWith(color, alpha, ${GLOW_FOG_SHARE}); }
  void paintMurk(vec3 color, float alpha) { paintWith(color, alpha, 1.0); }
`;

export const ground = {
  vertex: /* glsl */ `${vertexInputs}
    void main() {
      vCard = vec2(position.x, -position.y);
      float age = uPhase - ignition(aStyle.y) * 0.76;
      float rise = smoothstep(0.0, min(0.12, 0.28 / uSeconds), age);
      float heat = 1.0 - smoothstep(0.57 + aStyle.x * 0.005, 0.91, uPhase);
      vLook = vec4(aStyle.x, rise, heat, aStyle.w);
      float sine = sin(aStyle.z);
      float cosine = cos(aStyle.z);
      vec2 local = mat2(cosine, sine, -sine, cosine) * (vCard * aPatch.zw);
      vec4 mvPosition = viewMatrix * anchor(vec3(local.x * uRadius, uLift, local.y * uRadius));
      ${project}
    }
  `,
  fragment: /* glsl */ `${fragmentInputs}
    void main() {
      float seed = vLook.x;
      float rise = vLook.y;
      if (rise <= 0.0001) discard;
      vec2 p = vCard;
      vec2 keyed = p + vec2(seed, -seed);
      float bed = noise(keyed * 3.0);
      float grit = noise(keyed * 22.0);
      float growth = mix(0.35, 1.0, rise);
      float crooked = sin(p.x * 3.9 + seed) * 0.17 + (bed - 0.5) * 0.24;
      float range = length(vec2(p.x * 0.91, p.y + crooked));
      float edge = (0.64 + 0.31 * bed + 0.12 * grit) * growth - range;
      float cardEdge = 1.0 - smoothstep(0.84, 1.0, max(abs(p.x), abs(p.y)));
      float shape = smoothstep(-0.06, 0.11, edge) * cardEdge;
      if (shape < 0.005) discard;

      float life = 1.0 - smoothstep(0.86, 1.0, uPhase);
      float heat = vLook.z;
      float t = uPhase * uSeconds;
      float breath = 0.79 + 0.21 * sin(t * (3.2 + bed * 5.7) + seed + bed * 11.0);
      float fuel = smoothstep(0.29, 0.78, bed) * vLook.w;
      float seams = abs(noise(keyed * vec2(9.0, 12.0) + bed * 1.5) - 0.5);
      float veins = (1.0 - smoothstep(0.012, 0.085, seams)) * smoothstep(0.38, 0.71, grit);
      float specks = smoothstep(0.67, 0.91, grit) * (0.42 + 0.58 * breath);
      float embers = (veins * 0.77 + specks * 0.65) * fuel * (0.55 + heat * 0.45);
      float glow = heat * breath * fuel * (0.44 + 0.24 * bed);
      vec3 soot = mix(vec3(0.0045, 0.0036, 0.0031), vec3(0.028, 0.014, 0.009), bed * grit);
      vec3 emberTint = mix(vec3(0.84, 0.085, 0.005), vec3(1.28, 0.23, 0.015), heat);
      vec3 color = soot + glow * vec3(0.70, 0.16, 0.022) + embers * emberTint;
      float density = (0.46 + 0.20 * bed + 0.25 * embers) * mix(0.65, 1.0, smoothstep(0.41, 0.65, vLook.w));
      paint(color, shape * rise * life * density);
    }
  `,
};

export const flame = {
  vertex: /* glsl */ `${vertexInputs}
    void main() {
      vCard = vec2(position.x, position.y * 0.5 + 0.5);
      float seed = aStyle.x;
      float t = uPhase * uSeconds;
      float start = ignition(aStyle.y);
      float lightUp = smoothstep(0.0, min(0.17, 0.24 / uSeconds), uPhase - start);
      float dieDown = 1.0 - smoothstep(0.64 + rand(seed) * 0.11, 0.82 + rand(seed) * 0.08, uPhase);
      float strength = lightUp * dieDown;
      float lick = 0.89 + 0.12 * sin(t * aStyle.w * 6.3 + seed)
                        + 0.10 * sin(t * aStyle.w * 10.7 - seed * 1.5);
      float flare = 1.0 + (1.0 - smoothstep(0.06, 0.24, uPhase)) * 0.18;
      float tip = vCard.y * aPatch.w * uHeight * lick * flare * strength;
      vec4 world = anchor(vec3(0.0, uLift, 0.0));

      vec3 toEye = cameraPosition - world.xyz;
      vec2 forward = normalize(toEye.xz + vec2(0.0, 0.00001));
      vec2 right = vec2(forward.y, -forward.x);
      float pitch = max(0.0, toEye.y) / max(0.001, length(toEye));
      float tilt = pitch * 0.39;
      vec2 sway = vec2(cos(seed), sin(seed)) * (0.10 + 0.11 * sin(t * aStyle.w * 2.7 + seed));
      world.xz += right * vCard.x * aPatch.z * uRadius * mix(0.55, 1.0, strength);
      world.xz += (uFlow * 0.28 + sway - forward * tilt) * tip;
      world.y += tip * sqrt(1.0 - tilt * tilt);
      vec4 mvPosition = viewMatrix * world;
      float nearFade = smoothstep(0.25, 1.2, -mvPosition.z) * smoothstep(0.38, 2.25, length(toEye.xz));
      vLook = vec4(seed, strength * nearFade, aStyle.z, aStyle.w);
      ${project}
    }
  `,
  fragment: /* glsl */ `${fragmentInputs}
    void main() {
      if (vLook.y < 0.003) discard;
      float x = vCard.x;
      float y = vCard.y;
      float seed = vLook.x;
      float t = uPhase * uSeconds * vLook.w;
      vec2 flow = vec2(x * 2.4 + seed, y * 3.25 - t * 4.5);
      float billows = noise(flow);
      float ripples = noise(flow * vec2(2.91, 1.97) + vec2(seed * 2.0, t * 1.38));
      #ifdef FIRE_DETAIL
        ripples = ripples * 0.72 + 0.28 * noise(flow * vec2(6.8, 4.3) + seed);
      #endif

      float bend = y * (0.47 * sin(t * 3.2 - y * 4.8 + seed) + (billows - 0.5) * 0.55);
      float width = (0.79 + (billows - 0.5) * 0.31) * pow(max(0.0, 1.0 - y), 0.77);
      float mainTongue = width - abs(x - bend) + (ripples - 0.54) * (0.15 + 0.29 * y);
      float branchSide = step(0.5, fract(seed)) * 2.0 - 1.0;
      float branchBend = bend + branchSide * (0.32 + 0.19 * y);
      float branch = (0.23 + (billows - 0.5) * 0.23) * (1.0 - y) - abs(x - branchBend);
      branch -= max(0.0, y - (0.41 + 0.32 * billows)) * 0.8;
      float body = max(mainTongue, branch);
      float top = 0.76 + 0.17 * billows + 0.16 * ripples;
      float tips = 1.0 - smoothstep(top - 0.11, min(top, 1.0), y);
      float contact = 0.015 + 0.10 * abs(x) + 0.075 * (ripples - billows);
      float foot = smoothstep(max(0.0, contact), max(0.0, contact) + 0.105, y);
      float cardEdge = 1.0 - smoothstep(0.79, 0.99, abs(x));
      float opacity = smoothstep(-0.045, 0.103, body) * foot * tips * cardEdge;
      opacity *= (0.72 + 0.26 * billows) * vLook.y;
      if (opacity < 0.009) discard;

      float fold = smoothstep(0.21, 0.74, ripples * 0.71 + billows * 0.29);
      float warmth = smoothstep(-0.05, 0.55, body) * (1.0 - 0.68 * y);
      float core = smoothstep(0.27, 0.75, body) * (1.0 - smoothstep(0.14, 0.71, y));
      vec3 red = vec3(0.74, 0.027, 0.0018);
      vec3 copper = vec3(1.04, 0.21, 0.012);
      vec3 gold = vec3(1.24, 0.50, 0.034);
      vec3 cream = vec3(1.36, 1.04, 0.46);
      vec3 color = mix(red, copper, clamp(warmth * 1.52 + fold * 0.28, 0.0, 1.0));
      color = mix(color, gold, warmth * fold);
      color = mix(color, cream, core * (0.34 + 0.66 * fold) * vLook.z);
      paint(color, opacity * vLook.z);
    }
  `,
};

export const smoke = {
  vertex: /* glsl */ `${vertexInputs}
    void main() {
      vCard = position.xy;
      float seed = aStyle.x;
      float period = min(0.49, (2.0 + 0.7 * aStyle.w) / uSeconds);
      float first = ignition(aStyle.y) + period * (0.12 + 0.76 * aStyle.z);
      float cycle = max(0.0, floor((uPhase - first) / period));
      float born = first + cycle * period;
      float age = (uPhase - born) / period;
      float seedCycle = seed + cycle * 3.41;
      float opacity = smoothstep(0.0, 0.17, age) * (1.0 - smoothstep(0.49, 0.98, age));
      opacity *= 1.0 - smoothstep(0.63, 0.78, born);
      float rise = max(age, 0.0);
      vec2 eddy = vec2(sin(seedCycle), cos(seedCycle)) * (0.09 + rise * 0.22);
      vec2 drift = (uFlow * (0.17 + 0.60 * rise) * rise + eddy) * uHeight;
      float height = aPatch.w * (0.35 + rise * 0.81) * uHeight;
      vec4 mvPosition = viewMatrix * anchor(vec3(drift.x, height, drift.y));
      float nearFade = smoothstep(1.05, 3.9, -mvPosition.z);
      float extent = aPatch.z * uHeight * (0.44 + rise * 0.85) * step(0.001, opacity * nearFade);
      mvPosition.xy += vCard * extent * vec2(1.07, 0.94);
      vLook = vec4(seedCycle, opacity * nearFade, rise, rand(seedCycle));
      ${project}
    }
  `,
  fragment: /* glsl */ `${fragmentInputs}
    void main() {
      if (vLook.y < 0.003) discard;
      float turn = vLook.x + vLook.z * (vLook.w - 0.5) * 2.4;
      float sine = sin(turn);
      float cosine = cos(turn);
      vec2 p = mat2(cosine, sine, -sine, cosine) * vCard;
      vec2 sampleAt = p * 2.55 + vec2(vLook.x, -vLook.z * 0.69);
      float clouds = noise(sampleAt);
      float curls = clouds;
      #ifdef FIRE_DETAIL
        curls = 0.72 * clouds + 0.28 * noise(sampleAt * 2.17 + clouds * 0.65);
      #endif
      float radius = length(p + vec2(0.12 * (clouds - 0.5), 0.0));
      float silhouette = 1.0 - smoothstep(0.09, 0.62 + 0.36 * curls, radius);
      float opacity = silhouette * (0.23 + 0.30 * curls) * vLook.y;
      float reflectedHeat = (1.0 - smoothstep(0.05, 0.72, vLook.z)) * (0.5 - 0.5 * vCard.y);
      vec3 cool = mix(vec3(0.009, 0.010, 0.014), vec3(0.059, 0.057, 0.056), curls);
      vec3 color = mix(cool, vec3(0.21, 0.072, 0.026), reflectedHeat * (0.25 + clouds * 0.33));
      paintMurk(color, opacity);
    }
  `,
};

export const spark = {
  vertex: /* glsl */ `${vertexInputs}
    void main() {
      vCard = position.xy;
      float period = min(0.35, (0.96 + aStyle.w * 0.67) / uSeconds);
      float first = ignition(aStyle.y) * 0.65 + period * aStyle.z * 0.79;
      float cycle = max(0.0, floor((uPhase - first) / period));
      float born = first + cycle * period;
      float p = max(0.0, (uPhase - born) / period);
      float h = aStyle.x + cycle * 6.18;
      float impact = (1.0 - step(0.5, cycle)) * (1.0 - smoothstep(0.03, 0.24, first));
      float angle = h * 2.99;
      vec2 direction = vec2(cos(angle), sin(angle));
      vec2 speed = direction * mix(0.18, 0.42, impact) + uFlow * 0.23;
      float height = (aPatch.w * p * (1.77 - 1.28 * p) + (1.0 - impact) * 0.17) * uHeight;
      vec2 start = direction * 0.045;
      vec2 drift = (speed * p + start) * uHeight;
      drift += vec2(sin(h + p * 4.3), cos(h + p * 3.4)) * p * (1.0 - impact) * 0.075 * uHeight;
      vec4 mvPosition = viewMatrix * anchor(vec3(drift.x, height + uLift, drift.y));

      vec3 velocity = vec3(speed.x, aPatch.w * (1.77 - 2.56 * p), speed.y);
      vec2 projected = (viewMatrix * vec4(velocity, 0.0)).xy;
      vec2 along = normalize(projected + vec2(0.0, 0.0001));
      vec2 across = vec2(along.y, -along.x);
      float opacity = smoothstep(0.0, 0.065, p) * (1.0 - smoothstep(0.49, 0.95, p));
      opacity *= (1.0 - smoothstep(0.64, 0.84, born)) * smoothstep(0.24, 0.73, -mvPosition.z);
      float width = aPatch.z * uHeight * step(0.001, opacity);
      float trail = width * (1.6 + impact * 2.3 + length(projected) * 1.14);
      mvPosition.xy += across * position.x * width + along * position.y * trail;
      vLook = vec4(h, opacity, p, impact);
      ${project}
    }
  `,
  fragment: /* glsl */ `${fragmentInputs}
    void main() {
      float head = clamp(vCard.y * 0.5 + 0.5, 0.0, 1.0);
      float streak = (1.0 - smoothstep(0.12, 1.0, abs(vCard.x))) * pow(head, 1.55);
      streak *= 1.0 - smoothstep(0.72, 1.0, vCard.y);
      float glint = 0.80 + 0.20 * sin(vLook.x + vLook.z * 17.0);
      vec3 orange = vec3(1.0, 0.12, 0.005);
      vec3 gold = vec3(1.0, 0.82, 0.36);
      vec3 color = mix(orange, gold, head * (1.0 - vLook.z * 0.59));
      paint(color, streak * glint * vLook.y * 0.94);
    }
  `,
};
