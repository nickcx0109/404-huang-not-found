import * as THREE from 'three';
import { EVENTS } from '../../game/events.js';
import { pickupPlacement } from './PickupModelLibrary.js';
import { standardPickupModels } from './standardPickupModels.js';

const DEFAULT_COLORS = Object.freeze({ body: '#4b504e', outline: '#ffb03a' });
const FLOOR_CLEARANCE = 0.025;
const RING_PADDING = 0.08;
const PULSE_PER_SECOND = 2.4;

/** Ground models and a shared pulsing ring for local and mirrored online pickups. */
export class WeaponPickupViews {
  constructor(scene, field, events, { colors = DEFAULT_COLORS, clock = () => performance.now() / 1000,
    models = standardPickupModels() } = {}) {
    this.scene = scene;
    this.field = field;
    this.clock = clock;
    this.models = models;
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.ring = new THREE.RingGeometry(0.85, 1, 24);
    this.ring.rotateX(-Math.PI / 2);
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.55, metalness: 0.3 });
    this.outlineMaterial = new THREE.MeshBasicMaterial({ color: colors.outline,
      fog: false, transparent: true, depthWrite: false });
    this._pulsedAt = -1;
    this.views = new Map();
    for (const pickup of field.pickups) this.views.set(pickup.id, this._create(pickup));
    this._unsubscribe = events.on(EVENTS.WEAPON_PICKED_UP, ({ pickupId }) => this.refresh(pickupId));
  }

  _create(pickup) {
    const root = new THREE.Group();
    root.name = 'pickup:' + pickup.id;
    root.position.set(pickup.position.x, 0, pickup.position.z);
    // A stable varied heading also keeps local and online poses consistent.
    root.rotation.y = (pickup.position.x * 1.7 + pickup.position.z * 0.9) % (Math.PI * 2);
    const fallback = new THREE.Mesh(this.box, this.bodyMaterial);
    const outline = new THREE.Mesh(this.ring, this.outlineMaterial);
    outline.position.y = 0.015;
    outline.onBeforeRender = () => this._pulse();
    root.add(fallback, outline);
    this.scene.add(root);
    const view = { root, fallback, outline, model: null, itemId: undefined, request: null };
    this._fit(view, pickup);
    return view;
  }

  _pulse() {
    const now = this.clock();
    if (now === this._pulsedAt) return;
    this._pulsedAt = now;
    this.outlineMaterial.opacity = 0.4 + 0.45 * (0.5 + 0.5 * Math.sin(now * PULSE_PER_SECOND));
  }

  refresh(pickupId) {
    const view = this.views.get(pickupId);
    const pickup = this.field.pickups.find(candidate => candidate.id === pickupId);
    if (view && pickup) this._fit(view, pickup);
  }

  _fit(view, pickup) {
    const id = pickup.empty ? null : pickup.weapon.id;
    if (id === view.itemId) return;
    view.itemId = id;
    view.request = null;
    view.root.visible = id !== null;
    if (view.model) view.root.remove(view.model);
    view.model = null;
    if (id === null) return;

    const { height, width, length } = this.field.catalog.entry(id).look;
    view.fallback.visible = true;
    view.fallback.scale.set(width, height, length);
    view.fallback.position.y = height / 2 + FLOOR_CLEARANCE;
    this._sizeRing(view.outline, width, length);
    const request = this.models.get(id).then(template => {
      if (!template || view.request !== request) return;
      const placement = pickupPlacement(template.bounds, length, FLOOR_CLEARANCE);
      const model = template.root.clone();
      model.scale.setScalar(placement.scale);
      model.position.set(placement.x, placement.y, placement.z);
      view.root.add(model);
      view.model = model;
      view.fallback.visible = false;
      this._sizeRing(view.outline, placement.width, placement.depth);
    }).catch(error => {
      if (view.request === request) console.warn('[pickups] ' + id + ': ' + error.message);
    });
    view.request = request;
  }

  _sizeRing(outline, width, depth) {
    // The ellipse encloses all four corners of the model's footprint.
    outline.scale.set(width * Math.SQRT1_2 + RING_PADDING, 1, depth * Math.SQRT1_2 + RING_PADDING);
  }

  dispose() {
    this._unsubscribe();
    for (const view of this.views.values()) {
      view.request = null;
      this.scene.remove(view.root);
    }
    this.views.clear();
    this.models.dispose();
    this.box.dispose();
    this.ring.dispose();
    this.bodyMaterial.dispose();
    this.outlineMaterial.dispose();
  }
}
