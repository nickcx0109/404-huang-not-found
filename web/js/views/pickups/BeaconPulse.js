/**
 * How a pickup beacon moves and breathes over time: a slow bob up and down and a soft pulse in
 * brightness. Each beacon has its own phase so a row of them does not blink in step. No three.js.
 */
export class BeaconPulse {
  /**
   * @param {{bob?: number, bobPerSecond?: number, dim?: number, bright?: number, pulsePerSecond?: number}} [options]
   *   bob: metres up and down from the resting height; dim..bright: brightness range, 0..1
   */
  constructor({ bob = 0.08, bobPerSecond = 1.6, dim = 0.65, bright = 1, pulsePerSecond = 2.4 } = {}) {
    if (!(bob >= 0) || !(dim >= 0) || !(bright <= 1) || !(dim <= bright)) throw new RangeError('Invalid beacon pulse');
    this.bob = bob;
    this.bobPerSecond = bobPerSecond;
    this.dim = dim;
    this.bright = bright;
    this.pulsePerSecond = pulsePerSecond;
  }

  /** A stable phase for a beacon standing at (x, z), so the same spot looks the same every run and online. */
  static phaseAt(x, z) {
    const phase = (x * 1.31 + z * 0.77) % (Math.PI * 2);
    return phase < 0 ? phase + Math.PI * 2 : phase;
  }

  /** Metres above the resting height at `time` seconds. */
  lift(time, phase = 0) {
    return this.bob * Math.sin(time * this.bobPerSecond + phase);
  }

  /** Brightness at `time` seconds, between `dim` and `bright`. */
  brightness(time, phase = 0) {
    return this.dim + (this.bright - this.dim) * (0.5 + 0.5 * Math.sin(time * this.pulsePerSecond + phase));
  }
}
