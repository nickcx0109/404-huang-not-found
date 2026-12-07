/** Name of the level prop that draws a fuel barrel (Ch3Props.fuelBarrel). */
export const FUEL_BARREL_PROP = 'fuel_barrel';
/** A barrel prop belongs to the barrel standing within this many metres of it. */
const MATCH_METRES = 0.3;
/** In a teammate's hands: how far in front of the carrier's centre, how high its foot, and how much smaller. */
const HELD_METRES = 0.42;
const HELD_HEIGHT = 0.35;
const HELD_SCALE = 0.72;

/**
 * Shows what has become of each fuel barrel, using the barrels the level already draws (the
 * `fuel_barrel` props): on the ground it stands where it lies (where the level put it, or where its
 * carrier went down); in a teammate's hands it is held in front of them; in your own hands (the
 * first-person FuelCan view draws it), in the lift or blown up it is not drawn. A barrel carried in
 * from another floor borrows the look of one of this floor's barrels.
 *
 * `field` is anything with `barrels` shaped like FuelBarrel (a FuelField, or a FuelMirror online).
 * No lights and no new materials. `update` is called once per frame.
 */
export class FuelBarrelViews {
  /**
   * @param {THREE.Object3D} root  the built level; its children include the barrel props
   * @param {{barrels: object[]}} field
   * @param {object} options
   * @param {string} options.localId  the player whose eyes the camera is
   * @param {(playerId: string) => {x: number, z: number, yaw?: number}|null} options.locate  where a player stands
   * @param {{on: (object: object) => object, dispose: () => void}|null} [options.outline]  an OutlineShell that
   *   puts a pulsing outline round every barrel prop (it rides along when a barrel moves); none: no outline
   */
  constructor(root, field, { localId, locate, outline = null }) {
    this.root = root;
    this.field = field;
    this.localId = localId;
    this.locate = locate;
    this.props = root.children.filter(object => object.userData.propName === FUEL_BARREL_PROP);
    this.outline = outline;
    /** prop -> its outline copy */
    this._outlines = new Map(this.props.map(object => [object, outline?.on(object) ?? null]));
    this._home = new Map(this.props.map(object => [object, { x: object.position.x, y: object.position.y, z: object.position.z,
      turn: object.rotation.y, scale: object.scale.x, visible: object.visible }]));
    /** barrel id -> the object that draws it */
    this._objects = new Map();
    /** Objects made here for barrels this floor has no prop for. */
    this._borrowed = new Set();
    this.update(0);
  }

  /** The prop standing where the barrel stands, a copy of one for a visitor, or null on a floor that draws no barrels. */
  _objectFor(barrel) {
    let object = this._objects.get(barrel.id);
    if (object) return object;
    const taken = new Set(this._objects.values());
    object = barrel.visiting ? null : this.props.find(prop => !taken.has(prop) &&
      Math.hypot(prop.position.x - barrel.home.x, prop.position.z - barrel.home.z) <= MATCH_METRES) ?? null;
    if (!object && this.props.length > 0) {
      object = this.props[0].clone();
      this._borrowed.add(object);
      this.root.add(object);
    }
    if (object) this._objects.set(barrel.id, object);
    return object;
  }

  update(dt) {
    const live = new Set();
    for (const barrel of this.field.barrels) {
      live.add(barrel.id);
      const object = this._objectFor(barrel);
      if (!object) continue;
      if (barrel.onGround) this._stand(object, barrel);
      else if (barrel.carried && barrel.carrierId !== this.localId) this._ride(object, barrel);
      else object.visible = false;
    }
    // A visitor that left with its carrier: its borrowed look goes too.
    for (const [id, object] of this._objects) {
      if (live.has(id)) continue;
      this._objects.delete(id);
      if (this._borrowed.delete(object)) this.root.remove(object);
    }
  }

  /** Online: the server's word on the barrels. In single player the field is the session's own and there is nothing to take. */
  applySnapshot(snapshot) {
    this.field.apply?.(snapshot?.fuel);
  }

  _stand(object, barrel) {
    const home = this._home.get(object);
    object.visible = true;
    object.position.set(barrel.position.x, home?.y ?? 0, barrel.position.z);
    object.rotation.y = home?.turn ?? 0;
    object.scale.setScalar(home?.scale ?? 1);
  }

  _ride(object, barrel) {
    const carrier = this.locate(barrel.carrierId);
    if (!carrier) {
      object.visible = false;
      return;
    }
    const yaw = carrier.yaw ?? 0;
    // Yaw 0 looks toward -Z and positive turns left, so in front of the carrier is (-sin, -cos).
    object.visible = true;
    object.position.set(carrier.x - Math.sin(yaw) * HELD_METRES, HELD_HEIGHT, carrier.z - Math.cos(yaw) * HELD_METRES);
    object.rotation.y = yaw;
    object.scale.setScalar(HELD_SCALE);
  }

  /** Puts every barrel of the level back where and how it stood, and removes the borrowed ones. */
  dispose() {
    for (const [object, shell] of this._outlines) if (shell) object.remove(shell);
    this._outlines.clear();
    this.outline?.dispose();
    for (const object of this._borrowed) this.root.remove(object);
    this._borrowed.clear();
    this._objects.clear();
    for (const [object, home] of this._home) {
      object.visible = home.visible;
      object.position.set(home.x, home.y, home.z);
      object.rotation.y = home.turn;
      object.scale.setScalar(home.scale);
    }
  }
}
