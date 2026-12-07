import { RemotePlayerViews } from './RemotePlayerViews.js';

/**
 * Draws a single-player run's AI teammates (G70) with the online teammate models: RemotePlayerViews fed from
 * LocalSquad#poses instead of snapshots. Builds nothing until the squad has a seat.
 */
export class LocalTeammateViews {
  constructor(scene, events, localId, squad, { doc = globalThis.document } = {}) {
    this.scene = scene;
    this.events = events;
    this.localId = localId;
    this.squad = squad;
    this.doc = doc;
    this.views = null;
    this._seats = 0;
    this._heroVersion = squad.heroVersion;
  }

  update(dt) {
    const { squad } = this;
    if (squad.size === 0) {
      this.dispose();
      return;
    }
    // The person comes first, so the AIs wear the second and third look, unless a hero was chosen (G73).
    const roster = () => squad.roster(this.localId);
    // The models keep the look they were built with, so another hero means making them again.
    if (squad.heroVersion !== this._heroVersion) {
      this._heroVersion = squad.heroVersion;
      this.dispose();
    }
    this.views ??= new RemotePlayerViews(this.scene, this.events, this.localId, id => squad.nameOf(id), {
      players: roster(), doc: this.doc,
    });
    if (squad.size !== this._seats) {
      this._seats = squad.size;
      this.views.setRoster(roster());
    }
    this.views.update(dt, squad.poses());
  }

  dispose() {
    this.views?.dispose();
    this.views = null;
    this._seats = 0;
  }
}
