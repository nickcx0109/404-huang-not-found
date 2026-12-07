import { LiftMarker } from '../game/fuel/LiftMarker.js';
import { NameTag } from './tags/NameTag.js';
import { ScreenTagSize } from './tags/TagSize.js';

/** Always as big on screen as a teammate's name seen from this many metres away. */
const LOOKS_LIKE_A_NAME_AT = 5;
/** The words' colour: pale normally, gold while the local player carries a barrel. */
const COLORS = Object.freeze(['#e8f4ff', '#ffc233']);

/**
 * The tag over the freight lift (chapter 3): 「貨梯：把燃料桶送到這裡」 and how far away it is, drawn
 * as a NameTag like a teammate's name, but through walls and one fixed size on screen (it neither
 * grows nor pulses). While the local player carries a barrel the words turn gold. What it says and
 * whether it shows is LiftMarker's job (pure); this only draws.
 *
 * `update(dt)` once per frame; `applySnapshot(snapshot)` online, to follow the server's barrels.
 */
export class FuelLiftMarkerView {
  /**
   * @param {THREE.Object3D} scene
   * @param {LiftMarker} marker
   * @param {object} options
   * @param {{barrels: object[]}} options.field  a FuelField, or a FuelMirror online
   * @param {string} options.localId
   * @param {() => {x: number, z: number}} options.position  where the local player stands
   * @param {{t: Function}} options.i18n
   * @param {Document|null} [options.doc]
   */
  constructor(scene, marker, { field, localId, position, i18n, doc = globalThis.document }) {
    this.scene = scene;
    this.marker = marker;
    this.field = field;
    this.localId = localId;
    this.position = position;
    this.i18n = i18n;
    this.tag = new NameTag({ size: ScreenTagSize.likeWorldAt(LOOKS_LIKE_A_NAME_AT), throughWalls: true, doc });
    this.sprite = this.tag.sprite;
    this.sprite.name = 'fuel-lift-marker';
    this.sprite.position.set(marker.spot.x, marker.spot.y, marker.spot.z);
    this.sprite.visible = false;
    this.scene.add(this.sprite);
    this.update(0);
  }

  update() {
    const marker = this.marker.update(this.position(), LiftMarker.readField(this.field, this.localId));
    this.sprite.visible = marker.visible;
    if (!marker.visible) return;
    this.tag.show(marker.text((key, params) => this.i18n.t(key, params)), COLORS[marker.emphasis]);
  }

  /** Online: the server's word on the barrels and on how many are in. In single player the field is the session's own. */
  applySnapshot(snapshot) {
    this.field.applySnapshot?.(snapshot);
  }

  dispose() {
    this.scene.remove(this.sprite);
    this.tag.dispose();
  }
}
