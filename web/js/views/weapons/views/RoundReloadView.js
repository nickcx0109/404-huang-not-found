import { WeaponState, WeaponView } from '../WeaponView.js';

/** Holds the open pose until gameplay finishes the reload. Each round adds one motion. */
class RoundReloadState extends WeaponState {
  constructor(view, opening, round) {
    super(view);
    this.clip = opening;
    this.round = round;
  }

  enter() {
    this.restart();
  }

  restart() {
    this.openTime = 0;
    this.queuedRounds = 0;
    this.roundTime = 0;
    this.closing = false;
  }

  get canReload() { return this.closing; }

  update(dt) {
    if (!this.closing || this.queuedRounds > 0) {
      const opening = Math.min(dt, this.clip.duration - this.openTime);
      this.openTime += opening;
      dt -= opening;
    }
    while (this.queuedRounds > 0 && dt > 0) {
      const remaining = this.round.duration - this.roundTime;
      if (dt < remaining) {
        this.roundTime += dt;
        return;
      }
      dt -= remaining;
      this.queuedRounds--;
      this.roundTime = 0;
    }
    if (!this.closing || this.queuedRounds > 0) return;
    this.openTime = Math.max(0, this.openTime - dt);
    if (this.openTime === 0) this.view.machine.change(this.view.states.idle);
  }

  sample(channels) {
    this.clip.sample(this.openTime, channels);
    if (this.queuedRounds > 0) this.round.sample(this.roundTime, channels);
  }
}

/** A first-person view driven by individual ROUND_LOADED cues, independent of ammo counts. */
export class RoundReloadView extends WeaponView {
  createStates() {
    const { reload, loadRound } = this.constructor.clips;
    return { ...super.createStates(), reload: new RoundReloadState(this, reload, loadRound) };
  }

  reload(seconds, force = false) {
    if (!force && !this.canReload) return false;
    this._play(this.states.reload);
    return true;
  }

  loadRound() {
    // A simulation step can deliver the first round before the next render sees the reload.
    if (this.state !== this.states.reload) this.reload(0, true);
    this.state.queuedRounds++;
    return true;
  }

  finishReload(interrupted = false) {
    if (interrupted) super.finishReload();
    else if (this.state === this.states.reload) this.state.closing = true;
  }
}
