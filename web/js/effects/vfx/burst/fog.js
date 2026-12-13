// burst/fog.js — the game uses scene.fog; ShaderMaterial ignores it unless we do it ourselves.
// Additive parts fade out in fog, alpha-blended parts tint toward the fog colour.

export function fogUniforms(THREE) {
  return {
    uFogColor: { value: new THREE.Color() },
    uFogMode: { value: 0 },
    uFogDensity: { value: 0 },
    uFogNear: { value: 1 },
    uFogFar: { value: 100 },
  };
}

/** Copies scene.fog into the material's uniforms; call from onBeforeRender. */
export function applyFog(material, scene) {
  const u = material.uniforms, fog = scene && scene.fog;
  if (!fog) { u.uFogMode.value = 0; return; }
  u.uFogColor.value.copy(fog.color);
  if (fog.isFogExp2) { u.uFogMode.value = 1; u.uFogDensity.value = fog.density; }
  else { u.uFogMode.value = 2; u.uFogNear.value = fog.near; u.uFogFar.value = fog.far; }
}

export const FOG_FRAG_PARS = `
uniform vec3 uFogColor;
uniform float uFogMode;
uniform float uFogDensity;
uniform float uFogNear;
uniform float uFogFar;
float fogAmount(float depth) {
  if (uFogMode > 1.5) return smoothstep(uFogNear, uFogFar, depth);
  if (uFogMode > 0.5) { float d = uFogDensity * depth; return 1.0 - exp(-d * d); }
  return 0.0;
}`;
