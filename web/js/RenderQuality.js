const TIERS = new Map([
  ['low', { pixelRatioCap: 0.75, shadowMapSize: 0, bloomLevels: 0, antialias: false }],
  ['medium', { pixelRatioCap: 1, shadowMapSize: 1024, bloomLevels: 3 }],
  ['high', { pixelRatioCap: 1.5, shadowMapSize: 2048, bloomLevels: 4 }],
]);

export class RenderQuality {
  constructor(override, settings = null, onChange = () => {}) {
    this.tier = TIERS.get(override ?? settings?.get('quality'));
    this.unsubscribe = override == null && settings?.onChange('quality', value => {
      this.tier = TIERS.get(value);
      onChange();
    });
  }

  dispose() {
    if (this.unsubscribe) this.unsubscribe();
  }

  get pixelRatioCap() {
    return this.tier?.pixelRatioCap ?? 1.5;
  }

  get antialias() {
    return this.tier?.antialias;
  }

  applyTo(style) {
    if (!this.tier) return style;
    const { shadowMapSize, bloomLevels } = this.tier;
    const shadow = style.flashlight.shadow;
    return {
      ...style,
      flashlight: {
        ...style.flashlight,
        shadow: shadow && { ...shadow, enabled: shadow.enabled && shadowMapSize > 0,
          mapSize: shadowMapSize },
      },
      post: {
        ...style.post,
        bloom: { ...style.post.bloom, levels: bloomLevels },
      },
    };
  }
}
