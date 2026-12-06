/** Name of the level prop that draws the key card (Ch3AccessProps.keycard). */
export const KEYCARD_PROP = 'ch3_keycard';
/** Name of the level prop that draws the lift's door (Ch3AccessProps.elevatorDoor). */
export const ELEVATOR_DOOR_PROP = 'ch3_elevator_door';
/** How long the leaves take to slide. */
export const SLIDE_SECONDS = 0.9;

const ease = t => t * t * (3 - 2 * t);

/**
 * Makes the level's own key card and lift door follow the game: the card leaves the desk once
 * somebody has taken it; the door's lamps change from locked to open and its leaves slide apart
 * when the lift unlocks. The props say which of their parts do what (`userData.access`, see
 * Ch3AccessProps), so this file knows nothing about their shape and has no `three`.
 *
 * `source` is anything with `accessStatus` (the objective in single player, an AccessMirror online).
 */
export class AccessPropViews {
  /**
   * @param {{children: object[]}} root  the built level
   * @param {{accessStatus: {keycard: boolean, open: boolean}, apply?: (record: object) => boolean}} source
   * @param {{slideSeconds?: number}} [options]
   */
  constructor(root, source, { slideSeconds = SLIDE_SECONDS } = {}) {
    this.source = source;
    this.slideSeconds = slideSeconds;
    const props = root?.children ?? [];
    this.cards = props.filter(object => object.userData?.propName === KEYCARD_PROP);
    this.doors = props.filter(object => object.userData?.propName === ELEVATOR_DOOR_PROP && object.userData.access)
      .map(object => object.userData.access);
    /** 0 = shut, 1 = fully open. A level entered with the lift already open starts open. */
    this._slide = source.accessStatus.open ? 1 : 0;
    this._lamps = null;
    this.update(0);
  }

  update(dt) {
    const status = this.source.accessStatus;
    for (const card of this.cards) card.visible = !status.keycard;

    if (status.open !== this._lamps) {
      this._lamps = status.open;
      for (const door of this.doors) {
        for (const object of door.locked) object.visible = !status.open;
        for (const object of door.open) object.visible = status.open;
      }
    }

    const target = status.open ? 1 : 0;
    if (this._slide === target && this._placed) return;
    const step = this.slideSeconds > 0 ? dt / this.slideSeconds : 1;
    this._slide = target > this._slide ? Math.min(target, this._slide + step) : Math.max(target, this._slide - step);
    const amount = ease(this._slide);
    for (const door of this.doors) {
      for (const leaf of door.leaves) {
        leaf.object.position.x = leaf.shutX * (1 - amount) + leaf.openX * amount;
        leaf.object.scale.x = (1 - amount) + leaf.openScale * amount;
      }
    }
    this._placed = true;
  }

  /** Online: the server's word. Taking the same record twice changes nothing, so sharing a mirror with AccessViews is safe. */
  applySnapshot(snapshot) {
    this.source.apply?.(snapshot?.access);
  }

  /** Puts the props back as the level built them. */
  dispose() {
    for (const card of this.cards) card.visible = true;
    for (const door of this.doors) {
      for (const object of door.locked) object.visible = true;
      for (const object of door.open) object.visible = false;
      for (const leaf of door.leaves) {
        leaf.object.position.x = leaf.shutX;
        leaf.object.scale.x = 1;
      }
    }
    this.cards = [];
    this.doors = [];
  }
}
