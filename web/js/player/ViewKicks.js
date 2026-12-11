/**
 * Combines recovering camera shakes so PlayerCombat can apply their per-frame turns together.
 */
export class ViewKicks {
  /** @param {...{update(dt: number): {pitch: number, yaw: number}, dispose(): void}} kicks */
  constructor(...kicks) {
    this.kicks = kicks;
    this._out = { pitch: 0, yaw: 0 };
  }

  update(dt) {
    const out = this._out;
    out.pitch = 0;
    out.yaw = 0;
    for (const kick of this.kicks) {
      const turn = kick.update(dt);
      out.pitch += turn.pitch;
      out.yaw += turn.yaw;
    }
    return out;
  }

  dispose() {
    for (const kick of this.kicks) kick.dispose();
  }
}
