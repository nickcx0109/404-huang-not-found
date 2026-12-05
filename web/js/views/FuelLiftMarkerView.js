import * as THREE from 'three';
import { LiftMarker } from '../game/fuel/LiftMarker.js';

const CANVAS_HEIGHT = 72;
/** World height of the sign when it is seen from close by, and how much bigger it is while carrying. */
const BASE_HEIGHT = 0.62;
const CARRY_SCALE = 1.35;
/** Beyond this many metres the sign stops growing, so it does not swallow the screen from far away. */
const GROW_FROM = 5;
const GROW_UNTIL = 40;
const PULSE_HZ = 2;
const PULSE_SIZE = 0.09;
const DRAW_ORDER = 1000;
const LOOKS = Object.freeze([
  { text: '#e8f4ff', border: '#4fa3ff', back: 'rgba(6, 12, 22, 0.62)' },
  { text: '#fff3b0', border: '#ffc233', back: 'rgba(30, 18, 2, 0.8)' },
]);

/**
 * The sign over the freight lift, drawn through walls like the name over a teammate's head but with
 * depth testing off and drawn last: 「貨梯：把燃料桶送到這裡」 and how far away it is. It grows with
 * distance so it stays readable, and while the local player carries a barrel it turns gold, gets
 * bigger and pulses. What it says and whether it shows is LiftMarker's job (pure); this only draws.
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
    this.doc = doc;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
    }));
    this.sprite.name = 'fuel-lift-marker';
    this.sprite.renderOrder = DRAW_ORDER;
    this.sprite.position.set(marker.spot.x, marker.spot.y, marker.spot.z);
    this.sprite.visible = false;
    this.scene.add(this.sprite);
    this._drawn = null;
    this._aspect = 1;
    this._time = 0;
    this.update(0);
  }

  update(dt) {
    this._time += dt;
    const marker = this.marker.update(this.position(), LiftMarker.readField(this.field, this.localId));
    this.sprite.visible = marker.visible;
    if (!marker.visible) return;
    const text = marker.text((key, params) => this.i18n.t(key, params));
    const key = marker.emphasis + '|' + text;
    if (key !== this._drawn) this._paint(text, marker.emphasis, key);
    const grow = 1 + Math.min(Math.max(marker.distance - GROW_FROM, 0), GROW_UNTIL - GROW_FROM) / GROW_FROM * 0.5;
    const pulse = marker.emphasis ? 1 + Math.sin(this._time * Math.PI * 2 * PULSE_HZ) * PULSE_SIZE : 1;
    const height = BASE_HEIGHT * grow * pulse * (marker.emphasis ? CARRY_SCALE : 1);
    this.sprite.scale.set(height * this._aspect, height, 1);
  }

  /** Online: the server's word on the barrels. In single player the field is the session's own. */
  applySnapshot(snapshot) {
    this.field.apply?.(snapshot?.fuel);
  }

  _paint(text, emphasis, key) {
    this._drawn = key;
    const canvas = this.doc?.createElement?.('canvas');
    const context = canvas?.getContext?.('2d');
    if (!context) return;
    const look = LOOKS[emphasis];
    const font = 'bold 40px "Microsoft JhengHei", "Noto Sans TC", "Courier New", sans-serif';
    context.font = font;
    const width = Math.ceil(context.measureText(text).width) + 40;
    canvas.width = width;
    canvas.height = CANVAS_HEIGHT;
    context.font = font;
    context.textBaseline = 'middle';
    context.fillStyle = look.back;
    context.fillRect(0, 0, width, CANVAS_HEIGHT);
    context.strokeStyle = look.border;
    context.lineWidth = emphasis ? 8 : 4;
    context.strokeRect(0, 0, width, CANVAS_HEIGHT);
    context.fillStyle = look.text;
    context.fillText(text, 20, CANVAS_HEIGHT / 2 + 2);
    const material = this.sprite.material;
    material.map?.dispose();
    material.map = new THREE.CanvasTexture(canvas);
    material.needsUpdate = true;
    this._aspect = width / CANVAS_HEIGHT;
  }

  dispose() {
    this.scene.remove(this.sprite);
    this.sprite.material.map?.dispose();
    this.sprite.material.dispose();
  }
}
