import * as THREE from 'three';
import { paintTag } from './TagLook.js';
import { WorldTagSize } from './TagSize.js';

/** Drawn after everything else, so a tag seen through a wall is not hidden by what was drawn later. */
const THROUGH_WALLS_ORDER = 1000;

/**
 * One name tag: a sprite showing a line of text on TAG_LOOK's dark strip, one fixed size (a TagSize
 * strategy). The teammates' names and the chapter 3 freight lift tag are both one of these.
 *
 * Put `sprite` where the tag should hang; `show(text, color)` whenever the words or colour may have
 * changed (it only repaints when they did); `dispose()` when done.
 */
export class NameTag {
  /**
   * @param {object} [options]
   * @param {import('./TagSize.js').TagSize} [options.size]  a teammate's: fixed in the world
   * @param {boolean} [options.throughWalls]  drawn on top of walls instead of hidden by them
   * @param {Document|null} [options.doc]
   */
  constructor({ size = new WorldTagSize(), throughWalls = false, doc = globalThis.document } = {}) {
    this.size = size;
    this.doc = doc;
    const material = new THREE.SpriteMaterial({
      transparent: true, depthWrite: false, fog: false, sizeAttenuation: size.sizeAttenuation,
    });
    if (throughWalls) material.depthTest = false;
    this.sprite = new THREE.Sprite(material);
    if (throughWalls) this.sprite.renderOrder = THROUGH_WALLS_ORDER;
    this.text = null;
    this.color = null;
  }

  show(text, color) {
    if (text === this.text && color === this.color) return;
    this.text = text;
    this.color = color;
    const material = this.sprite.material;
    material.map?.dispose();
    material.map = null;
    const canvas = this.doc?.createElement?.('canvas');
    const context = canvas?.getContext?.('2d');
    if (!context) return;
    const aspect = paintTag(canvas, context, text, color);
    material.map = new THREE.CanvasTexture(canvas);
    material.needsUpdate = true;
    this.size.apply(this.sprite, aspect);
  }

  dispose() {
    this.sprite.parent?.remove(this.sprite);
    this.sprite.material.map?.dispose();
    this.sprite.material.dispose();
  }
}
