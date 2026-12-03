/**
 * Where a hit came from, as the player sees it. No DOM, only arithmetic.
 * Yaw follows PlayerController: 0 looks toward -Z, positive turns left.
 */
export class HitDirection {
  /** The four screen sides that can light up, each facing one direction around the player. */
  static SIDES = Object.freeze([
    Object.freeze({ name: 'front', angle: 0 }),
    Object.freeze({ name: 'right', angle: Math.PI / 2 }),
    Object.freeze({ name: 'back', angle: Math.PI }),
    Object.freeze({ name: 'left', angle: -Math.PI / 2 }),
  ]);

  /**
   * Angle of a point seen from the player, in radians:
   * 0 straight ahead, +π/2 to the right, -π/2 to the left, ±π behind.
   */
  static angle(playerX, playerZ, yaw, x, z) {
    const dx = x - playerX;
    const dz = z - playerZ;
    const ahead = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
    const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    return Math.atan2(right, ahead);
  }

  /**
   * How much of a hit from `angle` the side facing `sideAngle` shows, 0..1: all of it when the
   * hit comes straight from that side, half-and-half between two neighbours at 45°, none from
   * the opposite half. Shares below `cutoff` count as none, so a hit from the left does not
   * also tint the top and bottom.
   */
  static share(angle, sideAngle, cutoff = 0.25) {
    const share = Math.cos(angle - sideAngle);
    return share >= cutoff ? share : 0;
  }
}
