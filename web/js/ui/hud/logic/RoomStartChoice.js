import { StartLevels } from '../../../level/StartLevels.js';

/** Server-owned run start: a local choice only requests a change, never predicts it. */
export class RoomStartChoice {
  constructor(catalog = new StartLevels()) {
    this.catalog = catalog;
    this.value = null;
    this.locked = true;
    this.handler = null;
  }

  show(status) {
    this.value = status.startLevel ?? status.level ?? null;
    this.locked = status.state !== 'team-lobby' || status.isHost === false;
  }

  choose(level) {
    if (!this.locked && this.catalog.has(level) && level !== this.value) this.handler?.(level);
  }
}
