import * as THREE from 'three';
import { BeaconPulse } from './BeaconPulse.js';

const TEXTURE_SIZE = 64;

/** A soft round glow, white in the middle and fading to nothing at the edge, made once in code. */
function glowTexture() {
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4);
  const middle = (TEXTURE_SIZE - 1) / 2;
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const distance = Math.min(1, Math.hypot(x - middle, y - middle) / middle);
      // A small bright core and a wide soft halo.
      const glow = Math.max(0, 1 - distance);
      const value = Math.round(255 * Math.min(1, Math.pow(glow, 1.25) * 1.05 + Math.pow(glow, 5) * 0.7));
      const at = (y * TEXTURE_SIZE + x) * 4;
      data[at] = data[at + 1] = data[at + 2] = 255;
      data[at + 3] = value;
    }
  }
  const texture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, THREE.RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Glowing markers floating over the pickups on the ground, so guns, ammo boxes, bandages and
 * grenades are seen from 10–15 m away on a dark map. All beacons of one pickup view are a single
 * THREE.Points (one draw call): a soft glow sprite that bobs and breathes (BeaconPulse), added on top
 * of the colours (additive), not hidden by fog but hidden behind walls. No lights are added.
 * A beacon that is not lit (an empty spot, a resting ammo box) is drawn black, which adds nothing.
 *
 * The owner adds one beacon per pickup, sets its colour and whether it is lit, and the points update
 * themselves just before they are drawn from `clock()`.
 */
export class PickupBeacons {
  /**
   * @param {THREE.Scene} scene
   * @param {number} capacity  how many beacons at most
   * @param {{clock?: () => number, size?: number, pulse?: BeaconPulse}} [options]  size: glow diameter in metres
   */
  constructor(scene, capacity, { clock = () => performance.now() / 1000, size = 1.6, pulse = new BeaconPulse() } = {}) {
    this.scene = scene;
    this.clock = clock;
    this.pulse = pulse;
    this.beacons = [];
    this.positions = new Float32Array(Math.max(1, capacity) * 3);
    this.colors = new Float32Array(Math.max(1, capacity) * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);
    this.texture = glowTexture();
    this.material = new THREE.PointsMaterial({ size, map: this.texture, vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'pickup-beacons';
    // The beacons bob and move with the pickups, so the bounding sphere is never right; there are few.
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.onBeforeRender = () => this.update(this.clock());
    this._color = new THREE.Color();
    this._updatedAt = null;
    scene.add(this.points);
  }

  /**
   * Adds a beacon standing at `position` ({x, z}) whose glow floats `height` metres up.
   * @returns {number} its index, for setColor and setLit
   */
  add(position, { color = '#ffb03a', height = 0.7, lit = true } = {}) {
    if (this.beacons.length * 3 >= this.positions.length) throw new RangeError('No room for another pickup beacon');
    const index = this.beacons.length;
    this.beacons.push({ x: position.x, z: position.z, height, lit, r: 0, g: 0, b: 0,
      phase: BeaconPulse.phaseAt(position.x, position.z) });
    this.setColor(index, color);
    this.geometry.setDrawRange(0, this.beacons.length);
    this._updatedAt = null;
    return index;
  }

  setColor(index, color) {
    const beacon = this.beacons[index];
    this._color.set(color);
    beacon.r = this._color.r;
    beacon.g = this._color.g;
    beacon.b = this._color.b;
    this._updatedAt = null;
  }

  setLit(index, lit) {
    if (this.beacons[index].lit === lit) return;
    this.beacons[index].lit = lit;
    this._updatedAt = null;
  }

  /** Moves and colours every beacon for `time` seconds; called by the points before each draw. */
  update(time) {
    if (time === this._updatedAt) return;
    this._updatedAt = time;
    const { positions, colors, pulse } = this;
    for (let index = 0; index < this.beacons.length; index++) {
      const beacon = this.beacons[index];
      const at = index * 3;
      positions[at] = beacon.x;
      positions[at + 1] = beacon.height + pulse.lift(time, beacon.phase);
      positions[at + 2] = beacon.z;
      const light = beacon.lit ? pulse.brightness(time, beacon.phase) : 0;
      colors[at] = beacon.r * light;
      colors[at + 1] = beacon.g * light;
      colors[at + 2] = beacon.b * light;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.beacons.length = 0;
  }
}
