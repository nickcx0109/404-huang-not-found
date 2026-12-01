/**
 * Registry of material factories for model parts named `glow_<kind>`. No Three.js, no DOM.
 *
 * A new glowing part kind only adds one `register(kind, createMaterial)` call instead of
 * branching inside `ModelLibrary`.
 */
export const GLOW_PREFIX = 'glow_';

function normalizeKind(kind) {
  if (typeof kind !== 'string' || !kind) return '';
  return kind.startsWith(GLOW_PREFIX) ? kind.slice(GLOW_PREFIX.length) : kind;
}

export class GlowMaterialRegistry {
  constructor() {
    this._factories = new Map();
  }

  /** Registers a material factory `(emitters) => material` for `glow_<kind>`. */
  register(kind, createMaterial) {
    if (typeof kind !== 'string' || !kind) throw new TypeError('A glow material needs a kind');
    const key = normalizeKind(kind);
    if (!key) throw new TypeError('A glow material needs a non-empty kind after ' + GLOW_PREFIX);
    if (typeof createMaterial !== 'function') {
      throw new TypeError('The glow material for ' + key + ' needs a factory function');
    }
    if (this._factories.has(key)) throw new TypeError('Duplicate glow material: ' + key);
    this._factories.set(key, createMaterial);
    return this;
  }

  has(kind) {
    const key = normalizeKind(kind);
    return key.length > 0 && this._factories.has(key);
  }

  get kinds() {
    return Array.from(this._factories.keys());
  }

  /** Builds the material for `kind` from `emitters`, or null when `kind` is unknown. */
  create(emitters, kind) {
    const key = normalizeKind(kind);
    if (!key) return null;
    const factory = this._factories.get(key);
    return factory ? factory(emitters) : null;
  }

  /** Builds the material for a `glow_<kind>` material name, or null if not prefixed or unknown. */
  forMaterialName(emitters, materialName) {
    if (typeof materialName !== 'string' || !materialName.startsWith(GLOW_PREFIX)) return null;
    return this.create(emitters, materialName.slice(GLOW_PREFIX.length));
  }

  /** The four standard glow kinds used by models (`accent`, `accent_faulty`, `alarm`, `screen`). */
  static standard() {
    return new GlowMaterialRegistry()
      .register('accent', (emitters) => emitters.accentMaterial())
      .register('accent_faulty', (emitters) => emitters.accentFaultyMaterial())
      .register('alarm', (emitters) => emitters.alarmMaterial())
      .register('screen', (emitters) => emitters.screenMaterial());
  }
}
