/** How tall a teammate's name tag is, in metres. */
export const TAG_HEIGHT = 0.28;

/**
 * How big a NameTag is drawn (Strategy). Both keep the tag one fixed size: neither grows nor pulses.
 * `sizeAttenuation` goes on the sprite material; `apply` sets the sprite's scale for a tag whose
 * picture is `aspect` times wider than tall.
 */
export class TagSize {
  /** @param {number} height  the sprite's scale.y */
  constructor(height) {
    this.height = height;
  }

  get sizeAttenuation() {
    throw new Error(this.constructor.name + ' must say whether it shrinks with distance');
  }

  /** @param {{scale: {set: Function}}} sprite */
  apply(sprite, aspect) {
    sprite.scale.set(this.height * aspect, this.height, 1);
  }
}

/** A fixed size in the world, so it looks smaller further away: a teammate's name over their head. */
export class WorldTagSize extends TagSize {
  constructor(height = TAG_HEIGHT) {
    super(height);
  }

  get sizeAttenuation() {
    return true;
  }
}

/**
 * A fixed size on screen, however far away it is. `height` is how tall it would be in metres one
 * metre from the camera, so `new ScreenTagSize(TAG_HEIGHT / 5)` is always as big as a teammate's
 * name seen from 5 m away.
 */
export class ScreenTagSize extends TagSize {
  get sizeAttenuation() {
    return false;
  }

  /** As big on screen as a WorldTagSize of `height` seen from `metres` away. */
  static likeWorldAt(metres, height = TAG_HEIGHT) {
    return new ScreenTagSize(height / metres);
  }
}
