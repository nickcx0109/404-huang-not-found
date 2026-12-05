import { HUANG_STATES } from '../../game/rescue/Huang.js';
import { HuangMotion } from '../../play/huangMotion.js';

/** 1/s: how fast the drawn Huang catches up with the source (online snapshots come 20 times a second). */
export const HUANG_FOLLOW = 10;

const TAU = 2 * Math.PI;
const wrap = angle => angle - TAU * Math.round(angle / TAU);

/**
 * Draws Huang (play mode only) from anything with `huangStatus` (the RescueObjective in single player,
 * a HuangMirror online). The body comes from an injected factory (HuangFigure in the browser) with
 * place(x, z, yaw), pose(pose), show(visible), dispose(); without one it draws nothing.
 */
export class HuangView {
  /**
   * @param {{huangStatus: object, apply?: (record: object) => boolean}} source
   * @param {{figure?: () => object}} [parts]  called once, here, so the mesh and its shader exist before the boss dies
   */
  constructor(source, { figure } = {}) {
    this.source = source;
    this.figure = figure ? figure() : null;
    this.motion = null;
    this.shown = false;
    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.rise = 0;
  }

  update(dt) {
    if (!this.figure) return;
    const status = this.source.huangStatus;
    if (status.state === HUANG_STATES.HIDDEN) {
      if (this.shown) {
        this.figure.show(false);
        this.shown = false;
      }
      return;
    }
    if (!this.shown) {
      this.x = status.x;
      this.z = status.z;
      this.yaw = status.yaw;
      this.rise = status.rise;
      this.motion = new HuangMotion();
    } else {
      const k = Math.min(1, dt * HUANG_FOLLOW);
      this.x += (status.x - this.x) * k;
      this.z += (status.z - this.z) * k;
      this.yaw += wrap(status.yaw - this.yaw) * k;
      this.rise = status.state === HUANG_STATES.RISING ? this.rise + (status.rise - this.rise) * k : 1;
    }
    const pose = this.motion.update(dt, { x: this.x, z: this.z, rise: this.rise });
    this.figure.place(this.x, this.z, this.yaw);
    this.figure.pose(pose);
    if (!this.shown) {
      this.figure.show(true);
      this.shown = true;
    }
  }

  applySnapshot(snapshot) {
    this.source.apply?.(snapshot?.huang);
  }

  dispose() {
    this.figure?.dispose();
    this.figure = null;
  }
}
