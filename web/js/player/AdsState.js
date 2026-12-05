/** Pure Sniper aim-down-sights state. */
export class AdsState {
  constructor() { this.requested = false; }
  setRequested(value) { this.requested = Boolean(value); }
  update({ weaponId, locked, canMove, reloading, downed }) {
    return this.requested && weaponId === 'sniper' && locked && canMove && !reloading && !downed;
  }
}
