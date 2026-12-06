const TAU = Math.PI * 2;
/** Arrows by how far the target is to the left of straight ahead, in eighths of a turn (0 = ahead, then counter-clockwise). */
const ARROWS = ['↑', '↖', '←', '↙', '↓', '↘', '→', '↗'];

/**
 * Where a place is from where a player stands and looks: whole metres and a coarse arrow (eight
 * directions, relative to the way they face, so up means straight ahead). Pure data: no DOM and no
 * Three.js, so the HUD only has to print `metres` and `arrow`.
 *
 * A player's `yaw` is the controller's: the way they look is (-sin yaw, -cos yaw) on the ground,
 * and a bigger yaw turns them to the left.
 */
export class TargetHint {
  constructor() {
    this.metres = 0;
    this.arrow = ARROWS[0];
  }

  /**
   * @param {{x: number, z: number, yaw?: number}} from  the player
   * @param {{x: number, z: number}} target  the place
   * @returns {TargetHint} this
   */
  measure(from, target) {
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    this.metres = Math.round(Math.hypot(dx, dz));
    if (dx === 0 && dz === 0) {
      this.arrow = ARROWS[0];
      return this;
    }
    const left = (Math.atan2(-dx, -dz) - (from.yaw ?? 0) + TAU * 4) % TAU;
    this.arrow = ARROWS[Math.round(left / (TAU / ARROWS.length)) % ARROWS.length];
    return this;
  }

  /** @param {(key: string, params?: object) => string} t  an I18n's translate */
  text(t, lineKey) {
    return t('status.hint', { line: t(lineKey), metres: this.metres, arrow: this.arrow });
  }
}
